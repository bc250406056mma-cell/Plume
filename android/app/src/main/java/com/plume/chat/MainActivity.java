package com.plume.chat;

import android.Manifest;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import java.util.ArrayList;
import java.util.Locale;
import org.json.JSONObject;

/**
 * Android WebView has no dictation and no voices for speechSynthesis, so the
 * app talks to the phone's own speech services here. The page reaches this
 * class as window.PlumeNative (see src/native.ts).
 */
public class MainActivity extends BridgeActivity {

    private TextToSpeech tts;
    private boolean ttsReady = false;
    private String ttsPending = null;

    private SpeechRecognizer recognizer;
    private String pendingLang = null;
    private boolean wantListening = false;

    private final Handler main = new Handler(Looper.getMainLooper());
    private static final int MIC_CODE = 4101;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        WebView web = getBridge().getWebView();
        web.getSettings().setMediaPlaybackRequiresUserGesture(false);
        web.addJavascriptInterface(new Bridge(), "PlumeNative");

        tts = new TextToSpeech(this, status -> {
            if (status != TextToSpeech.SUCCESS) return;
            ttsReady = true;
            tts.setLanguage(Locale.getDefault());
            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override
                public void onStart(String id) {}

                @Override
                public void onDone(String id) {
                    sendJs("window.__plumeTtsEnd&&window.__plumeTtsEnd()");
                }

                @Override
                public void onError(String id) {
                    sendJs("window.__plumeTtsEnd&&window.__plumeTtsEnd()");
                }
            });
            if (ttsPending != null) {
                String text = ttsPending;
                ttsPending = null;
                speakNow(text);
            }
        });
    }

    private void speakNow(String text) {
        if (tts == null || !ttsReady) return;
        tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "plume-tts");
    }

    private void sendJs(String script) {
        WebView web = getBridge() == null ? null : getBridge().getWebView();
        if (web == null) return;
        web.post(() -> web.evaluateJavascript(script, null));
    }

    private void sendEvent(JSONObject payload) {
        String json = JSONObject.quote(payload.toString());
        sendJs("window.__plumeNative&&window.__plumeNative(" + json + ")");
    }

    private void startRecognizer(String lang) {
        if (!SpeechRecognizer.isRecognitionAvailable(this)) {
            sendEvent(error("unavailable"));
            return;
        }
        stopRecognizer();
        recognizer = SpeechRecognizer.createSpeechRecognizer(this);
        recognizer.setRecognitionListener(new RecognitionListener() {
            @Override
            public void onReadyForSpeech(Bundle params) {}

            @Override
            public void onBeginningOfSpeech() {}

            @Override
            public void onRmsChanged(float rmsdB) {}

            @Override
            public void onBufferReceived(byte[] buffer) {}

            @Override
            public void onEndOfSpeech() {}

            @Override
            public void onError(int error) {
                sendEvent(error(errorCode(error)));
            }

            @Override
            public void onResults(Bundle results) {
                ArrayList<String> list =
                        results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                JSONObject out = new JSONObject();
                try {
                    out.put("type", "final");
                    out.put("text", list != null && !list.isEmpty() ? list.get(0) : "");
                } catch (Exception ignored) {
                    return;
                }
                sendEvent(out);
                sendEvent(end());
            }

            @Override
            public void onPartialResults(Bundle partialResults) {
                ArrayList<String> list =
                        partialResults.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                if (list == null || list.isEmpty()) return;
                try {
                    JSONObject out = new JSONObject();
                    out.put("type", "partial");
                    out.put("text", list.get(0));
                    sendEvent(out);
                } catch (Exception ignored) {}
            }

            @Override
            public void onEvent(int eventType, Bundle params) {}
        });

        android.content.Intent intent = new android.content.Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang);
        intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
        intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
        recognizer.startListening(intent);
    }

    private JSONObject error(String code) {
        JSONObject out = new JSONObject();
        try {
            out.put("type", "error");
            out.put("code", code);
        } catch (Exception ignored) {}
        sendEvent(end());
        return out;
    }

    private JSONObject end() {
        JSONObject out = new JSONObject();
        try {
            out.put("type", "end");
        } catch (Exception ignored) {}
        return out;
    }

    private String errorCode(int code) {
        switch (code) {
            case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS:
                return "denied";
            case SpeechRecognizer.ERROR_AUDIO:
            case SpeechRecognizer.ERROR_CLIENT:
                return "audio";
            case SpeechRecognizer.ERROR_NETWORK:
            case SpeechRecognizer.ERROR_NETWORK_TIMEOUT:
                return "network";
            case SpeechRecognizer.ERROR_NO_MATCH:
            case SpeechRecognizer.ERROR_SPEECH_TIMEOUT:
                return "no-speech";
            default:
                return "error";
        }
    }

    private void stopRecognizer() {
        if (recognizer == null) return;
        try {
            recognizer.cancel();
        } catch (Exception ignored) {}
        recognizer.destroy();
        recognizer = null;
    }

    private void beginListening(String lang) {
        pendingLang = lang;
        wantListening = true;
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
                != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(
                    this, new String[] {Manifest.permission.RECORD_AUDIO}, MIC_CODE);
            return;
        }
        startRecognizer(lang);
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode != MIC_CODE) return;
        boolean granted = grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED;
        if (!wantListening) return;
        wantListening = false;
        if (granted) startRecognizer(pendingLang == null ? "en-US" : pendingLang);
        else sendEvent(error("denied"));
    }

    @Override
    public void onDestroy() {
        stopRecognizer();
        if (tts != null) {
            tts.stop();
            tts.shutdown();
            tts = null;
        }
        super.onDestroy();
    }

    /** Methods the page calls as window.PlumeNative.* */
    public class Bridge {
        @JavascriptInterface
        public boolean canListen() {
            return SpeechRecognizer.isRecognitionAvailable(MainActivity.this);
        }

        @JavascriptInterface
        public void speak(String text) {
            main.post(() -> {
                if (ttsReady) speakNow(text);
                else ttsPending = text;
            });
        }

        @JavascriptInterface
        public void stopSpeaking() {
            main.post(() -> {
                ttsPending = null;
                if (tts != null) tts.stop();
            });
        }

        @JavascriptInterface
        public void startListening(String lang) {
            final String l = lang == null || lang.isEmpty() ? "en-US" : lang;
            main.post(() -> beginListening(l));
        }

        @JavascriptInterface
        public void stopListening() {
            main.post(() -> {
                wantListening = false;
                stopRecognizer();
            });
        }
    }
}
