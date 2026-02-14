import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('electronAPI', {
  grokAPI: (params: { endpoint: string; body: any; apiKey: string }) => 
    ipcRenderer.invoke('grok-api', params),
  grokAPIGet: (params: { endpoint: string; apiKey: string }) => 
    ipcRenderer.invoke('grok-api-get', params),
  claudeAPI: (params: { body: any; apiKey: string }) => 
    ipcRenderer.invoke('claude-api', params),
  fetchUrl: (url: string) => 
    ipcRenderer.invoke('fetch-url', url),
  fetchTumblrApi: (blogName: string) => 
    ipcRenderer.invoke('fetch-tumblr-api', blogName),
  openTumblrLogin: () => 
    ipcRenderer.invoke('open-tumblr-login'),
  closeTumblrLoginWindow: () => 
    ipcRenderer.invoke('close-tumblr-login-window'),
  fetchTumblrPageAuthenticated: (url: string) => 
    ipcRenderer.invoke('fetch-tumblr-page-authenticated', url),
  fetchTumblrApiAuthenticated: (blogName: string) => 
    ipcRenderer.invoke('fetch-tumblr-api-authenticated', blogName),
  fetchImage: (url: string) => 
    ipcRenderer.invoke('fetch-image', url),
  saveThumbnail: (cameraId: string, dataUrl: string) => 
    ipcRenderer.invoke('save-thumbnail', cameraId, dataUrl),
  loadThumbnail: (cameraId: string) => 
    ipcRenderer.invoke('load-thumbnail', cameraId),
  listThumbnails: () => 
    ipcRenderer.invoke('list-thumbnails'),
  deleteThumbnail: (cameraId: string) => 
    ipcRenderer.invoke('delete-thumbnail', cameraId),
});

// TypeScript declaration for the exposed API
declare global {
  interface Window {
    electronAPI: {
      grokAPI: (params: { endpoint: string; body: any; apiKey: string }) => Promise<any>;
      grokAPIGet: (params: { endpoint: string; apiKey: string }) => Promise<any>;
      claudeAPI: (params: { body: any; apiKey: string }) => Promise<any>;
      fetchUrl: (url: string) => Promise<string>;
      fetchTumblrApi: (blogName: string) => Promise<string | null>;
      openTumblrLogin: () => Promise<void>;
      closeTumblrLoginWindow: () => Promise<void>;
      fetchTumblrPageAuthenticated: (url: string) => Promise<string | null>;
      fetchTumblrApiAuthenticated: (blogName: string) => Promise<string | null>;
      fetchImage: (url: string) => Promise<string | null>;
      saveThumbnail: (cameraId: string, dataUrl: string) => Promise<void>;
      loadThumbnail: (cameraId: string) => Promise<string | null>;
      listThumbnails: () => Promise<string[]>;
      deleteThumbnail: (cameraId: string) => Promise<void>;
    };
  }
}
