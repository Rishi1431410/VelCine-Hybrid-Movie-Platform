package com.velcine.app;

import android.app.Activity;
import android.app.PictureInPictureParams;
import android.content.pm.PackageManager;
import android.os.Build;
import android.util.Rational;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "VelCinePip")
public class VelCinePipPlugin extends Plugin {

    @PluginMethod
    public void isSupported(PluginCall call) {
        JSObject ret = new JSObject();
        boolean supported = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
                getActivity() != null &&
                getActivity().getPackageManager().hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE);
        ret.put("supported", supported);
        call.resolve(ret);
    }

    @PluginMethod
    public void enterPictureInPicture(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            call.reject("Picture-in-Picture requires Android 8.0 (API level 26) or higher");
            return;
        }

        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Activity not available");
            return;
        }

        try {
            int width = call.getInt("aspectRatioWidth", 16);
            int height = call.getInt("aspectRatioHeight", 9);
            Rational rational = new Rational(Math.max(1, width), Math.max(1, height));

            PictureInPictureParams.Builder builder = new PictureInPictureParams.Builder();
            builder.setAspectRatio(rational);
            boolean entered = activity.enterPictureInPictureMode(builder.build());

            JSObject ret = new JSObject();
            ret.put("success", entered);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Failed to enter Picture-in-Picture mode: " + e.getMessage(), e);
        }
    }
}
