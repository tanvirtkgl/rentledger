const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("electronAPI", {
  invoices: {
    list: (ownerId) => ipcRenderer.invoke("invoices:list", ownerId),
    get: (id, ownerId) => ipcRenderer.invoke("invoices:get", id, ownerId),
    create: (payload) => ipcRenderer.invoke("invoices:create", payload),
    update: (id, patch, ownerId) => ipcRenderer.invoke("invoices:update", id, patch, ownerId),
    delete: (id, ownerId) => ipcRenderer.invoke("invoices:delete", id, ownerId)
  },
  payments: {
    create: (payload) => ipcRenderer.invoke("payments:create", payload),
    delete: (id, ownerId) => ipcRenderer.invoke("payments:delete", id, ownerId)
  },
  tenants: {
    list: (ownerId) => ipcRenderer.invoke("tenants:list", ownerId),
    create: (payload) => ipcRenderer.invoke("tenants:create", payload),
    update: (id, patch, ownerId) => ipcRenderer.invoke("tenants:update", id, patch, ownerId),
    delete: (id, ownerId) => ipcRenderer.invoke("tenants:delete", id, ownerId)
  },
  expenses: {
    list: (ownerId) => ipcRenderer.invoke("expenses:list", ownerId),
    create: (payload) => ipcRenderer.invoke("expenses:create", payload),
    update: (id, patch, ownerId) => ipcRenderer.invoke("expenses:update", id, patch, ownerId),
    delete: (id, ownerId) => ipcRenderer.invoke("expenses:delete", id, ownerId)
  },
  pdf: {
    generate: (invoice) => ipcRenderer.invoke("pdf:generate", invoice),
    generateSet: (invoice) => ipcRenderer.invoke("pdf:generate-set", invoice)
  },
  settings: {
    getCompany: (ownerId) => ipcRenderer.invoke("settings:company:get", ownerId),
    saveCompany: (payload) => ipcRenderer.invoke("settings:company:save", payload)
  }
});
