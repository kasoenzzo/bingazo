package es.bingazo.app;

import android.media.AudioManager;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Los botones de volumen del móvil suben y bajan la voz del presentador
        setVolumeControlStream(AudioManager.STREAM_MUSIC);
    }
}
