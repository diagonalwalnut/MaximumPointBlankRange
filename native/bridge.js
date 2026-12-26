// The only code that talks to Android. tools/web.mjs bundles it into the app; a browser never loads it.
import {Capacitor, registerPlugin} from '@capacitor/core';
import {App} from '@capacitor/app';
import {Geolocation} from '@capacitor/geolocation';
import {Clipboard} from '@capacitor/clipboard';
import {Directory, Encoding, Filesystem} from '@capacitor/filesystem';
import {Preferences} from '@capacitor/preferences';
import {Share} from '@capacitor/share';

const Address = registerPlugin('Address');

if (Capacitor.isNativePlatform()) {
  globalThis.mpbrNative = {
    get: async key => (await Preferences.get({key})).value,
    set: (key, value) => Preferences.set({key, value}),
    copy: text => Clipboard.write({string: text}),
    // Hands a file to Android's share sheet, so it can go to Drive, email or a folder.
    async shareFile(name, text) {
      const {uri} = await Filesystem.writeFile({path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8});
      await Share.share({files: [uri], dialogTitle: 'Save your backup'});
    },
    // Approximate location, asked for only when this is called.
    async location() {
      const {coords} = await Geolocation.getCurrentPosition({enableHighAccuracy: false, timeout: 20000, maximumAge: 600000});
      return {lat: coords.latitude, lon: coords.longitude};
    },
    address: text => Address.find({text}),
    info: () => App.getInfo(),
    onBack: handler => App.addListener('backButton', () => { if (!handler()) App.exitApp(); }),
  };
}
