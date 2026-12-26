package com.diagonalwalnut.pointblank;

import android.Manifest;
import android.content.Context;
import android.location.Address;
import android.location.Geocoder;
import android.location.Location;
import android.location.LocationManager;
import android.os.Build;
import android.os.CancellationSignal;
import android.os.Handler;
import android.os.Looper;
import androidx.core.content.ContextCompat;
import androidx.core.location.LocationManagerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.atomic.AtomicBoolean;

/** Approximate location, and turning an address or town into one. Both run only when the app's Get weather asks. */
@CapacitorPlugin(name = "Place", permissions = @Permission(alias = "location", strings = { Manifest.permission.ACCESS_COARSE_LOCATION }))
public class PlacePlugin extends Plugin {

    private static final long RECENT_MS = 30 * 60 * 1000;
    private static final long WAIT_MS = 20 * 1000;

    @PluginMethod
    public void locate(PluginCall call) {
        if (getPermissionState("location") == PermissionState.GRANTED) find(call);
        else requestPermissionForAlias("location", call, "asked");
    }

    @PermissionCallback
    private void asked(PluginCall call) {
        if (getPermissionState("location") == PermissionState.GRANTED) find(call);
        else call.reject("Location not allowed");
    }

    @SuppressWarnings("MissingPermission") // locate() and asked() check it first
    private void find(PluginCall call) {
        LocationManager manager = (LocationManager) getContext().getSystemService(Context.LOCATION_SERVICE);
        try {
            Location best = null;
            String provider = null;
            for (String p : manager.getProviders(true)) {
                // The GPS provider needs precise location, which this app doesn't ask for.
                if (p.equals(LocationManager.GPS_PROVIDER)) continue;
                Location last = manager.getLastKnownLocation(p);
                if (last != null && (best == null || last.getTime() > best.getTime())) best = last;
                if (p.equals(LocationManager.NETWORK_PROVIDER) || (provider == null && !p.equals(LocationManager.PASSIVE_PROVIDER))) provider = p;
            }
            if (best != null && System.currentTimeMillis() - best.getTime() < RECENT_MS) {
                answer(call, best.getLatitude(), best.getLongitude());
                return;
            }
            if (provider == null) {
                call.reject("Location is off");
                return;
            }
            AtomicBoolean done = new AtomicBoolean();
            CancellationSignal stop = new CancellationSignal();
            LocationManagerCompat.getCurrentLocation(manager, provider, stop, ContextCompat.getMainExecutor(getContext()), found -> {
                if (!done.compareAndSet(false, true)) return;
                if (found == null) call.reject("No location");
                else answer(call, found.getLatitude(), found.getLongitude());
            });
            new Handler(Looper.getMainLooper()).postDelayed(() -> {
                if (!done.compareAndSet(false, true)) return;
                stop.cancel();
                call.reject("No location");
            }, WAIT_MS);
        } catch (RuntimeException e) {
            call.reject("No location");
        }
    }

    @PluginMethod
    public void lookup(PluginCall call) {
        String text = call.getString("text", "");
        if (text.isEmpty() || !Geocoder.isPresent()) {
            call.reject("No address service");
            return;
        }
        Geocoder geocoder = new Geocoder(getContext(), Locale.US);
        if (Build.VERSION.SDK_INT >= 33) {
            geocoder.getFromLocationName(text, 1, new Geocoder.GeocodeListener() {
                @Override
                public void onGeocode(List<Address> found) {
                    first(call, found);
                }

                @Override
                public void onError(String message) {
                    call.reject("Address lookup failed");
                }
            });
        } else {
            old(geocoder, text, call);
        }
    }

    @SuppressWarnings("deprecation") // the only way before Android 13
    private void old(Geocoder geocoder, String text, PluginCall call) {
        new Thread(() -> {
            try {
                first(call, geocoder.getFromLocationName(text, 1));
            } catch (Exception e) {
                call.reject("Address lookup failed");
            }
        }).start();
    }

    private void first(PluginCall call, List<Address> found) {
        if (found == null || found.isEmpty()) call.reject("Not found");
        else answer(call, found.get(0).getLatitude(), found.get(0).getLongitude());
    }

    private void answer(PluginCall call, double lat, double lon) {
        JSObject o = new JSObject();
        o.put("lat", lat);
        o.put("lon", lon);
        call.resolve(o);
    }
}
