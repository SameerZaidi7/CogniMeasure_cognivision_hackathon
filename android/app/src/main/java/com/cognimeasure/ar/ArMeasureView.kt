package com.cognimeasure.ar

import android.view.MotionEvent
import android.widget.FrameLayout
import com.facebook.react.bridge.Arguments
import com.facebook.react.uimanager.ThemedReactContext
import com.google.ar.core.Anchor
import com.google.ar.core.Config
import com.google.ar.core.Plane
import com.google.ar.core.Pose
import com.google.ar.core.TrackingState
import io.github.sceneview.ar.ARSceneView
import io.github.sceneview.ar.node.AnchorNode
import io.github.sceneview.node.Node
import io.github.sceneview.math.Position
import io.github.sceneview.math.Rotation
import io.github.sceneview.math.Scale
import kotlin.math.sqrt

class ArMeasureView(private val reactContext: ThemedReactContext) : FrameLayout(reactContext) {

    private val arSceneView = ARSceneView(reactContext)
    private val anchors = mutableListOf<Anchor>()
    private val markerNodes = mutableListOf<Node>()
    private var lineNode: Node? = null
    private var startedDispatched = false
    private var lastTrackingEmitMs = 0L

    init {
        addView(arSceneView, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
    }

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        configureSession()
        
        arSceneView.onSessionUpdated = { _, frame ->
            val state = frame.camera.trackingState
            onFrame(state)
        }

        arSceneView.setOnTouchListener { _, event ->
            if (event.action == MotionEvent.ACTION_UP) {
                handleTap(event.x, event.y)
            }
            true
        }

        if (!startedDispatched) {
            startedDispatched = true
            dispatchReactEvent("onStarted")
        }
    }

    override fun onDetachedFromWindow() {
        clearAll()
        arSceneView.destroy()
        super.onDetachedFromWindow()
    }

    private fun configureSession() {
        arSceneView.configureSession { session, config ->
            config.planeFindingMode = Config.PlaneFindingMode.HORIZONTAL_AND_VERTICAL
            config.depthMode = if (session.isDepthModeSupported(Config.DepthMode.AUTOMATIC)) {
                Config.DepthMode.AUTOMATIC
            } else {
                Config.DepthMode.DISABLED
            }
            config.lightEstimationMode = Config.LightEstimationMode.ENVIRONMENTAL_HDR
        }
    }

    private fun onFrame(state: TrackingState) {
        val now = System.currentTimeMillis()
        if (now - lastTrackingEmitMs < 500) return
        lastTrackingEmitMs = now
        
        dispatchReactEvent("onTrackingState", Arguments.createMap().apply {
            putString("state", state.name)
        })
    }

    private fun handleTap(x: Float, y: Float) {
        val frame = arSceneView.frame ?: return
        if (frame.camera.trackingState != TrackingState.TRACKING) return

        val hitResults = frame.hitTest(x, y)
        val hit = hitResults.firstOrNull { hit ->
            val trackable = hit.trackable
            trackable is Plane && trackable.isPoseInPolygon(hit.hitPose)
        }

        val anchor = hit?.createAnchor() ?: return
        addPoint(anchor)
    }

    private fun addPoint(anchor: Anchor) {
        anchors.add(anchor)
        
        val anchorNode = AnchorNode(arSceneView.engine, anchor)
        // In SceneView 2.x, we can add a simple node as a marker
        // For simplicity in this hackathon, we'll just use the anchor node itself
        // and maybe a small sphere if we can easily create one.
        // But even just the anchor is enough to track the position.
        
        arSceneView.addChildNode(anchorNode)
        markerNodes.add(anchorNode)

        dispatchReactEvent("onPointAdded", Arguments.createMap().apply {
            putInt("index", anchors.size - 1)
        })

        if (anchors.size >= 2) {
            val prevAnchor = anchors[anchors.size - 2]
            val currentAnchor = anchors.last()
            measureBetween(prevAnchor, currentAnchor)
        }
    }

    private fun measureBetween(a: Anchor, b: Anchor) {
        val poseA = a.pose
        val poseB = b.pose
        
        val dx = poseA.tx() - poseB.tx()
        val dy = poseA.ty() - poseB.ty()
        val dz = poseA.tz() - poseB.tz()
        
        val distanceMeters = sqrt(dx * dx + dy * dy + dz * dz)
        
        dispatchReactEvent("onMeasured", Arguments.createMap().apply {
            putDouble("distanceMeters", distanceMeters.toDouble())
            putString("distanceText", formatDistance(distanceMeters))
        })
    }

    private fun formatDistance(meters: Float): String {
        return if (meters < 1.0) {
            String.format("%.1f cm", meters * 100)
        } else {
            String.format("%.2f m", meters)
        }
    }

    fun clearAll() {
        anchors.forEach { it.detach() }
        anchors.clear()
        markerNodes.forEach { arSceneView.removeChildNode(it) }
        markerNodes.clear()
        lineNode?.let { arSceneView.removeChildNode(it) }
        lineNode = null
    }

    fun undoLastPoint() {
        if (anchors.isNotEmpty()) {
            anchors.removeAt(anchors.size - 1).detach()
            val lastNode = markerNodes.removeAt(markerNodes.size - 1)
            arSceneView.removeChildNode(lastNode)
        }
    }
}
