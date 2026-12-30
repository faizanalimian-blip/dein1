// Der Code in dieser Datei lädt auf allen Seiten deiner Website

import { local } from 'wix-storage';
import wixWindow from 'wix-window';

$w.onReady(function () {
  if (!local.getItem("firstTimePopupShown")) {
    wixWindow.openLightbox("Newsletter");
    local.setItem("firstTimePopupShown", "yes");
  }
});
