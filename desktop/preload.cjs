"use strict";
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld(
  "forgeDesktop",
  Object.freeze({
    photo: (k, v) => ipcRenderer.sendSync("forge:photo", k, v),
    csv: (s) => ipcRenderer.invoke("forge:csv", s),
    load: () => ipcRenderer.sendSync("forge:load"),
    save: (value) => ipcRenderer.sendSync("forge:save", value),
    history: () => ipcRenderer.sendSync("forge:history"),
    export: (value) => ipcRenderer.invoke("forge:export", value),
    restore: (id) => ipcRenderer.invoke("forge:restore", id),
    folder: () => ipcRenderer.invoke("forge:folder"),
  }),
);
