package com.diagonalwalnut.pointblank;

import android.location.Address;
import android.location.Geocoder;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.util.List;
import java.util.Locale;

/** Turns a typed address or town into coordinates with the phone's own address lookup. */
@CapacitorPlugin(name = "Address")
public class AddressPlugin extends Plugin {

    @PluginMethod
    @SuppressWarnings("deprecation") // The listener form needs Android 13; this one works on every version we support.
    public void find(PluginCall call) {
        String text = call.getString("text", "");
        if (text == null || text.trim().isEmpty() || !Geocoder.isPresent()) {
            call.reject("unavailable");
            return;
        }
        // Plugin methods already run off the screen's thread.
        try {
            List<Address> found = new Geocoder(getContext(), Locale.US).getFromLocationName(text, 1);
            JSObject out = new JSObject();
            if (found != null && !found.isEmpty() && found.get(0).hasLatitude() && found.get(0).hasLongitude()) {
                out.put("lat", found.get(0).getLatitude());
                out.put("lon", found.get(0).getLongitude());
                out.put("label", found.get(0).getAddressLine(0));
            }
            call.resolve(out);
        } catch (IOException | IllegalArgumentException e) {
            call.reject("lookup failed");
        }
    }
}
