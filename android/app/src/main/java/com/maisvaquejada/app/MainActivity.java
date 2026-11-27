package com.maisvaquejada.app;

import android.content.Intent;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.WindowManager;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    private void allowScreenshots() {
        // Remove qualquer bloqueio de captura de tela (FLAG_SECURE)
        if (getWindow() != null) {
            getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        allowScreenshots();
        // Aguarda plugins inicializarem e limpa novamente, caso algum reative o bloqueio
        new Handler(Looper.getMainLooper()).postDelayed(this::allowScreenshots, 300);
        new Handler(Looper.getMainLooper()).postDelayed(this::allowScreenshots, 1000);
    }

    @Override
    protected void onResume() {
        super.onResume();
        allowScreenshots();
        new Handler(Looper.getMainLooper()).postDelayed(this::allowScreenshots, 300);
        new Handler(Looper.getMainLooper()).postDelayed(this::allowScreenshots, 1000);
    }

    @Override
    public void onAttachedToWindow() {
        super.onAttachedToWindow();
        allowScreenshots();
    }

    // onWindowFocusChanged deve ser public (mesma assinatura de Activity)
    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            allowScreenshots();
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
    }
}





