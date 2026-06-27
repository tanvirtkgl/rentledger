const { app, BrowserWindow, ipcMain, dialog, shell } = require("electron");
const path = require("node:path");

const isDevelopment = process.env.NODE_ENV === "development";
let mainWindow = null;
let dbApi = null;
let pdfApi = null;

function getRendererIndexPath() {
  const appRoot = app.isPackaged ? app.getAppPath() : path.join(__dirname, "..");
  return path.join(appRoot, "dist", "index.html");
}

async function loadElectronModules() {
  dbApi = await import("./database.js");
  pdfApi = await import("./pdfGenerator.js");
}

async function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1365,
    height: 768,
    minWidth: 1100,
    minHeight: 720,
    backgroundColor: "#eef4f8",
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      devTools: isDevelopment
    }
  });

  mainWindow.once("ready-to-show", () => {
    if (mainWindow) mainWindow.show();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });

  mainWindow.webContents.on("will-navigate", (event, url) => {
    const currentUrl = mainWindow && mainWindow.webContents.getURL();
    if (currentUrl && url !== currentUrl && /^https?:\/\//i.test(url)) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });

  try {
    if (isDevelopment) {
      await mainWindow.loadURL("http://127.0.0.1:5173");
      mainWindow.webContents.openDevTools({ mode: "detach" });
    } else {
      await mainWindow.loadFile(getRendererIndexPath());
    }
  } catch (error) {
    dialog.showErrorBox(
      "RentLedger failed to start",
      `Could not load the application window.\n\n${error && error.message ? error.message : String(error)}`
    );
  }
}

function registerIpcHandlers() {
  ipcMain.handle("invoices:list", (_event, ownerId) => dbApi.listInvoices(ownerId));
  ipcMain.handle("invoices:get", (_event, id, ownerId) => dbApi.getInvoice(id, ownerId));
  ipcMain.handle("invoices:create", (_event, payload) => dbApi.createInvoice(payload));
  ipcMain.handle("invoices:update", (_event, id, patch, ownerId) => dbApi.updateInvoice(id, patch, ownerId));
  ipcMain.handle("invoices:delete", (_event, id, ownerId) => dbApi.deleteInvoice(id, ownerId));

  ipcMain.handle("payments:create", (_event, payload) => dbApi.addPayment(payload));
  ipcMain.handle("payments:delete", (_event, id, ownerId) => dbApi.deletePayment(id, ownerId));

  ipcMain.handle("tenants:list", (_event, ownerId) => dbApi.listTenants(ownerId));
  ipcMain.handle("tenants:create", (_event, payload) => dbApi.createTenant(payload));
  ipcMain.handle("tenants:update", (_event, id, patch, ownerId) => dbApi.updateTenant(id, patch, ownerId));
  ipcMain.handle("tenants:delete", (_event, id, ownerId) => dbApi.deleteTenant(id, ownerId));

  ipcMain.handle("expenses:list", (_event, ownerId) => dbApi.listExpenses(ownerId));
  ipcMain.handle("expenses:create", (_event, payload) => dbApi.createExpense(payload));
  ipcMain.handle("expenses:update", (_event, id, patch, ownerId) => dbApi.updateExpense(id, patch, ownerId));
  ipcMain.handle("expenses:delete", (_event, id, ownerId) => dbApi.deleteExpense(id, ownerId));

  ipcMain.handle("settings:company:get", (_event, ownerId) => dbApi.getCompanySettings(ownerId));
  ipcMain.handle("settings:company:save", (_event, payload) => dbApi.saveCompanySettings(payload));

  ipcMain.handle("pdf:generate", async (_event, invoice) => {
    const focusedWindow = BrowserWindow.getFocusedWindow() || mainWindow;
    const { canceled, filePath } = await dialog.showSaveDialog(focusedWindow, {
      title: "Save combined invoice PDF",
      defaultPath: `${invoice.invoiceNumber}-${invoice.tenantName}-tenant-and-office.pdf`,
      filters: [{ name: "PDF", extensions: ["pdf"] }]
    });

    if (canceled || !filePath) return { canceled: true };

    const companySettings = await dbApi.getCompanySettings(invoice.ownerId);
    await pdfApi.generateInvoicePdf({ ...invoice, companySettings }, filePath, { copyMode: "combined" });
    return { canceled: false, filePath };
  });

  ipcMain.handle("pdf:generate-set", async (_event, invoice) => {
    const focusedWindow = BrowserWindow.getFocusedWindow() || mainWindow;
    const { canceled, filePaths } = await dialog.showOpenDialog(focusedWindow, {
      title: "Choose folder for tenant and office PDF copies",
      properties: ["openDirectory", "createDirectory"]
    });

    if (canceled || !filePaths || !filePaths[0]) return { canceled: true };

    const companySettings = await dbApi.getCompanySettings(invoice.ownerId);
    const paths = await pdfApi.generateInvoicePdfSet({ ...invoice, companySettings }, filePaths[0]);
    return { canceled: false, ...paths };
  });
}

app.setName("RentLedger");
if (process.platform === "win32") app.setAppUserModelId("com.rentledger.desktop");

app.whenReady().then(async () => {
  try {
    await loadElectronModules();
    registerIpcHandlers();
    await dbApi.initDatabase();
    await createWindow();
  } catch (error) {
    dialog.showErrorBox("RentLedger startup error", error && error.stack ? error.stack : String(error));
    app.quit();
  }

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
