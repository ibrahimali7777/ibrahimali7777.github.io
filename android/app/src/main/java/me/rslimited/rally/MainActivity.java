package me.rslimited.rally;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.util.Base64;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.core.content.FileProvider;
import androidx.webkit.WebViewAssetLoader;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.util.ArrayList;
import java.util.Locale;

/**
 * Rally: hosts the web app from bundled assets and adds native speech recognition
 * ("Hey Rally" voice commands) and text-to-speech, which Android WebView lacks.
 */
public class MainActivity extends Activity {
    private static final int REQ_MIC = 7;
    private static final String START_URL = "https://appassets.androidplatform.net/assets/www/app.html";

    private WebView web;
    private final Handler main = new Handler(Looper.getMainLooper());
    private SpeechRecognizer recognizer;
    private TextToSpeech tts;
    private boolean ttsReady = false;
    private boolean wantListening = false;
    private boolean isSpeaking = false;
    private String lang = "en-US";
    private int errorStreak = 0;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setStatusBarColor(Color.parseColor("#05070F"));
        getWindow().setNavigationBarColor(Color.parseColor("#05070F"));

        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#05070F"));
        setContentView(web);

        final WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setTextZoom(100);

        web.addJavascriptInterface(new Bridge(), "RallyNative");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return loader.shouldInterceptRequest(request.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri u = request.getUrl();
                if ("appassets.androidplatform.net".equals(u.getHost())) {
                    // The landing page lives on the website; inside the app go back to the app itself.
                    if (u.getPath() != null && u.getPath().endsWith("/www/")) {
                        openExternal(Uri.parse("https://rslimited.me/rally/"));
                        return true;
                    }
                    return false;
                }
                openExternal(u);
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(PermissionRequest request) {
                request.deny();
            }
        });

        tts = new TextToSpeech(this, status -> {
            if (status == TextToSpeech.SUCCESS) {
                ttsReady = true;
                applyTtsLanguage();
                tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    @Override public void onStart(String id) { isSpeaking = true; }
                    @Override public void onDone(String id) { speakFinished(); }
                    @Override public void onError(String id) { speakFinished(); }
                });
            }
        });

        if (savedInstanceState != null) web.restoreState(savedInstanceState);
        else web.loadUrl(START_URL);
    }

    private void openExternal(Uri u) {
        try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) { }
    }

    private void applyTtsLanguage() {
        if (!ttsReady) return;
        try {
            Locale l = Locale.forLanguageTag(lang);
            if (tts.isLanguageAvailable(l) >= TextToSpeech.LANG_AVAILABLE) tts.setLanguage(l);
            else tts.setLanguage(Locale.US);
        } catch (Exception ignored) { }
    }

    private void speakFinished() {
        isSpeaking = false;
        js("window.RallyVoiceNative && window.RallyVoiceNative.onSpeakDone()");
    }

    // ---------------------------------------------------------------- speech recognition

    private void startRecognizer() {
        if (!wantListening) return;
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQ_MIC);
            return;
        }
        if (!SpeechRecognizer.isRecognitionAvailable(this)) {
            sendState("unsupported");
            wantListening = false;
            return;
        }
        if (recognizer == null) {
            recognizer = SpeechRecognizer.createSpeechRecognizer(this);
            recognizer.setRecognitionListener(new Listener());
        }
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang);
        i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
        i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
        i.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getPackageName());
        i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 900L);
        i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 900L);
        try {
            recognizer.startListening(i);
        } catch (Exception e) {
            restartSoon(800);
        }
    }

    private void restartSoon(long ms) {
        main.removeCallbacks(restart);
        if (wantListening) main.postDelayed(restart, ms);
    }

    private final Runnable restart = this::startRecognizer;

    private void stopRecognizer() {
        main.removeCallbacks(restart);
        if (recognizer != null) {
            try { recognizer.cancel(); } catch (Exception ignored) { }
            try { recognizer.destroy(); } catch (Exception ignored) { }
            recognizer = null;
        }
    }

    private class Listener implements RecognitionListener {
        @Override public void onReadyForSpeech(Bundle params) { sendState("listening"); }
        @Override public void onBeginningOfSpeech() { }
        @Override public void onRmsChanged(float rmsdB) { }
        @Override public void onBufferReceived(byte[] buffer) { }
        @Override public void onEndOfSpeech() { }
        @Override public void onEvent(int eventType, Bundle params) { }

        @Override
        public void onError(int error) {
            if (error == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) {
                wantListening = false;
                sendState("denied");
                return;
            }
            if (error == SpeechRecognizer.ERROR_RECOGNIZER_BUSY || error == SpeechRecognizer.ERROR_CLIENT) {
                // Recreate a fresh recognizer when the service gets stuck.
                stopRecognizer();
            }
            errorStreak = Math.min(errorStreak + 1, 10);
            restartSoon(error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT ? 100 : 300L * errorStreak);
        }

        @Override
        public void onResults(Bundle results) {
            errorStreak = 0;
            deliver(results, true);
            restartSoon(80);
        }

        @Override
        public void onPartialResults(Bundle partial) {
            deliver(partial, false);
        }
    }

    private void deliver(Bundle b, boolean isFinal) {
        if (b == null) return;
        ArrayList<String> list = b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        if (list == null || list.isEmpty()) return;
        String text = list.get(0);
        if (text == null || text.trim().isEmpty()) return;
        js("window.RallyVoiceNative && window.RallyVoiceNative.onResult(" + JSONObject.quote(text) + "," + isFinal + ")");
    }

    private void sendState(String st) {
        js("window.RallyVoiceNative && window.RallyVoiceNative.onState(" + JSONObject.quote(st) + ")");
    }

    private void js(final String code) {
        main.post(() -> { if (web != null) web.evaluateJavascript(code, null); });
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode != REQ_MIC) return;
        if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
            startRecognizer();
        } else {
            wantListening = false;
            sendState("denied");
        }
    }

    // ---------------------------------------------------------------- JS bridge

    private class Bridge {
        @JavascriptInterface
        public void startListening(final String language) {
            main.post(() -> {
                if (language != null && !language.isEmpty() && !language.equals(lang)) {
                    lang = language;
                    stopRecognizer();
                    applyTtsLanguage();
                }
                wantListening = true;
                errorStreak = 0;
                startRecognizer();
            });
        }

        @JavascriptInterface
        public void stopListening() {
            main.post(() -> {
                wantListening = false;
                stopRecognizer();
                sendState("off");
            });
        }

        @JavascriptInterface
        public void speak(final String text) {
            main.post(() -> {
                if (!ttsReady || text == null) { speakFinished(); return; }
                isSpeaking = true;
                Bundle p = new Bundle();
                tts.speak(text, TextToSpeech.QUEUE_FLUSH, p, "rally-" + System.currentTimeMillis());
            });
        }

        @JavascriptInterface
        public void keepScreenOn(final boolean on) {
            main.post(() -> {
                if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }

        @JavascriptInterface
        public void setDark(final boolean dark) {
            main.post(() -> {
                int c = dark ? Color.parseColor("#05070F") : Color.parseColor("#EEF1F8");
                getWindow().setStatusBarColor(c);
                getWindow().setNavigationBarColor(c);
                if (web != null) web.setBackgroundColor(c);
                View d = getWindow().getDecorView();
                int flags = d.getSystemUiVisibility();
                if (dark) flags &= ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                else flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                if (Build.VERSION.SDK_INT >= 26) {
                    if (dark) flags &= ~View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                    else flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                }
                d.setSystemUiVisibility(flags);
            });
        }

        @JavascriptInterface
        public void shareImage(final String dataUrl, final String text) {
            main.post(() -> {
                try {
                    String b64 = dataUrl.substring(dataUrl.indexOf(',') + 1);
                    byte[] bytes = Base64.decode(b64, Base64.DEFAULT);
                    File dir = new File(getCacheDir(), "shared");
                    if (!dir.exists() && !dir.mkdirs()) return;
                    File f = new File(dir, "rally-match.png");
                    try (FileOutputStream out = new FileOutputStream(f)) { out.write(bytes); }
                    Uri uri = FileProvider.getUriForFile(MainActivity.this, "me.rslimited.rally.files", f);
                    Intent send = new Intent(Intent.ACTION_SEND);
                    send.setType("image/png");
                    send.putExtra(Intent.EXTRA_STREAM, uri);
                    send.putExtra(Intent.EXTRA_TEXT, text);
                    send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    startActivity(Intent.createChooser(send, "Share result"));
                } catch (Exception ignored) { }
            });
        }
    }

    // ---------------------------------------------------------------- lifecycle

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("(window.RallyBack && window.RallyBack()) ? 'y' : 'n'", value -> {
            if (value == null || !value.contains("y")) MainActivity.super.onBackPressed();
        });
    }

    @Override
    protected void onPause() {
        super.onPause();
        // The mic only runs while Rally is on screen.
        if (wantListening) stopRecognizer();
        if (ttsReady) tts.stop();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (wantListening) startRecognizer();
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        web.saveState(outState);
    }

    @Override
    protected void onDestroy() {
        wantListening = false;
        stopRecognizer();
        if (tts != null) tts.shutdown();
        if (web != null) web.destroy();
        super.onDestroy();
    }
}
