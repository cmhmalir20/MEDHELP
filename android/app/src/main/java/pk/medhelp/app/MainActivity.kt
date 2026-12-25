package pk.medhelp.app

import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.os.CancellationSignal
import android.view.View
import android.view.WindowManager
import android.webkit.RenderProcessGoneDetail
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.ComponentActivity
import androidx.activity.addCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.credentials.CredentialManager
import androidx.credentials.CredentialManagerCallback
import androidx.credentials.GetCredentialRequest
import androidx.credentials.GetCredentialResponse
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import org.json.JSONObject

/**
 * Opens the MEDHELP site in a window the phone refuses to capture.
 * The app holds no chapters: sign-in, approval, the one-device limit and the content all come from the site and Firebase.
 */
class MainActivity : ComponentActivity() {

    private val site: Uri = Uri.parse(BuildConfig.SITE)
    private val origin = "${site.scheme}://${site.authority}"
    private lateinit var holder: FrameLayout
    private lateinit var offline: View
    private var web: WebView? = null
    private var failed = false
    private var fileCallback: ValueCallback<Array<Uri>>? = null

    // The editor uploads the content file from the Admin tab.
    private val pickFile = registerForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        fileCallback?.onReceiveValue(if (uri == null) null else arrayOf(uri))
        fileCallback = null
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // Screenshots, screen recording, casting and the recent-apps preview all show a black screen.
        window.setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE)
        setContentView(R.layout.main)
        holder = findViewById(R.id.webHolder)
        offline = findViewById(R.id.offline)
        findViewById<View>(R.id.retry).setOnClickListener { load() }

        // Keep the page clear of the status bar, navigation bar, camera cut-out and keyboard.
        ViewCompat.setOnApplyWindowInsetsListener(findViewById(R.id.root)) { v, insets ->
            val i = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime()
            )
            v.setPadding(i.left, i.top, i.right, i.bottom)
            WindowInsetsCompat.CONSUMED
        }

        onBackPressedDispatcher.addCallback(this) {
            val w = web
            if (w != null && w.canGoBack()) w.goBack() else finish()
        }

        createWebView()
        load()
    }

    override fun onDestroy() {
        web?.let { holder.removeView(it); it.destroy() }
        web = null
        super.onDestroy()
    }

    private fun load() {
        failed = false
        web?.loadUrl(BuildConfig.SITE)
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun createWebView() {
        val w = WebView(this)
        web = w
        holder.addView(w, FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT)
        w.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = true // reads only the file the editor picks
            userAgentString = "$userAgentString MedhelpApp/${BuildConfig.VERSION_NAME}"
        }
        w.webViewClient = Client()
        w.webChromeClient = Chrome()
        // The page asks for Google sign-in through this channel. Only the MEDHELP site can see it.
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(w, "MedhelpApp", setOf(origin)) { _, message, _, isMainFrame, reply ->
                if (isMainFrame && message.data == "google-sign-in") googleSignIn(reply)
            }
        }
    }

    private fun ours(uri: Uri) = uri.scheme == site.scheme && uri.authority == site.authority

    private inner class Client : WebViewClient() {
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            if (ours(request.url)) return false
            // Guideline links and anything else outside MEDHELP open in the phone's browser.
            if (request.isForMainFrame && request.url.scheme in setOf("https", "http", "mailto", "tel")) {
                try {
                    startActivity(Intent(Intent.ACTION_VIEW, request.url))
                } catch (e: ActivityNotFoundException) {
                    // No app can open this link.
                }
            }
            return true
        }

        override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
            if (request.isForMainFrame) showOffline()
        }

        override fun onReceivedHttpError(view: WebView, request: WebResourceRequest, response: WebResourceResponse) {
            if (request.isForMainFrame) showOffline()
        }

        override fun onPageFinished(view: WebView, url: String) {
            if (!failed) offline.visibility = View.GONE
        }

        // Android can stop the page's process to free memory. Start a new one instead of closing the app.
        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
            holder.removeView(view)
            view.destroy()
            createWebView()
            load()
            return true
        }
    }

    private fun showOffline() {
        failed = true
        offline.visibility = View.VISIBLE
    }

    private inner class Chrome : WebChromeClient() {
        override fun onShowFileChooser(view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
            fileCallback?.onReceiveValue(null)
            fileCallback = callback
            return try {
                pickFile.launch("*/*")
                true
            } catch (e: ActivityNotFoundException) {
                fileCallback = null
                false
            }
        }
    }

    /** Google blocks its sign-in page inside web views, so the phone's own account sheet is used and the page receives the token. */
    private fun googleSignIn(reply: JavaScriptReplyProxy) {
        val request = GetCredentialRequest.Builder()
            .addCredentialOption(GetSignInWithGoogleOption.Builder(BuildConfig.GOOGLE_CLIENT_ID).build())
            .build()
        CredentialManager.create(this).getCredentialAsync(
            this, request, CancellationSignal(), ContextCompat.getMainExecutor(this),
            object : CredentialManagerCallback<GetCredentialResponse, GetCredentialException> {
                override fun onResult(result: GetCredentialResponse) {
                    val token = try {
                        GoogleIdTokenCredential.createFrom(result.credential.data).idToken
                    } catch (e: Exception) {
                        return answer("error", "failed")
                    }
                    answer("idToken", token)
                }

                override fun onError(e: GetCredentialException) {
                    answer("error", if (e is GetCredentialCancellationException) "cancelled" else "failed")
                }

                private fun answer(key: String, value: String) {
                    if (!isDestroyed && web != null) reply.postMessage(JSONObject().put(key, value).toString())
                }
            }
        )
    }
}
