"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
electron_1.contextBridge.exposeInMainWorld('electronAPI', {
    grokAPI: (params) => electron_1.ipcRenderer.invoke('grok-api', params),
    grokAPIGet: (params) => electron_1.ipcRenderer.invoke('grok-api-get', params),
    claudeAPI: (params) => electron_1.ipcRenderer.invoke('claude-api', params),
    fetchUrl: (url) => electron_1.ipcRenderer.invoke('fetch-url', url),
    fetchTumblrApi: (blogName) => electron_1.ipcRenderer.invoke('fetch-tumblr-api', blogName),
    openTumblrLogin: () => electron_1.ipcRenderer.invoke('open-tumblr-login'),
    closeTumblrLoginWindow: () => electron_1.ipcRenderer.invoke('close-tumblr-login-window'),
    fetchTumblrPageAuthenticated: (url) => electron_1.ipcRenderer.invoke('fetch-tumblr-page-authenticated', url),
    fetchTumblrApiAuthenticated: (blogName) => electron_1.ipcRenderer.invoke('fetch-tumblr-api-authenticated', blogName),
    fetchImage: (url) => electron_1.ipcRenderer.invoke('fetch-image', url),
    saveThumbnail: (cameraId, dataUrl) => electron_1.ipcRenderer.invoke('save-thumbnail', cameraId, dataUrl),
    loadThumbnail: (cameraId) => electron_1.ipcRenderer.invoke('load-thumbnail', cameraId),
    listThumbnails: () => electron_1.ipcRenderer.invoke('list-thumbnails'),
    deleteThumbnail: (cameraId) => electron_1.ipcRenderer.invoke('delete-thumbnail', cameraId),
});
