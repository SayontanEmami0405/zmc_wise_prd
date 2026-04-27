sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/json/JSONModel",
    "sap/m/MessageBox",
    "sap/m/MessageToast",
    "sap/ui/core/ValueState",
    "sap/m/Dialog",
    "sap/m/Input",
    "sap/m/Select",
    "sap/ui/core/Item",
    "sap/m/Button",
    "sap/m/VBox",
    "sap/m/Label",
    "sap/m/Column",
    "sap/ui/table/Column",
    "sap/m/Text",
    "sap/m/List",
    "sap/m/CustomListItem",
    "sap/m/HBox",
    "sap/ui/layout/form/SimpleForm",
    "sap/m/ScrollContainer",
    "sap/m/CheckBox",
    "sap/ui/Device"
], function (Controller, JSONModel, MessageBox, MessageToast, ValueState, Dialog, Input, Select, Item, Button, VBox, Label, MobileColumn, UITableColumn, Text, List, CustomListItem, HBox, SimpleForm, ScrollContainer, CheckBox, Device) {
    "use strict";

    return Controller.extend("zmcwiseprdapp.controller.MainView", {
        
        /**
         * Helper to get i18n text
         */
        getText: function (sKey, aArgs) {
            return this.getOwnerComponent().getModel("i18n").getResourceBundle().getText(sKey, aArgs);
        },
        
        _columnDialog: null,
        _addColumnDialog: null,
        
        
        onInit: function () {
            // Register device model so views can bind to device>/system/phone etc.
            var oDeviceModel = new JSONModel(Device);
            oDeviceModel.setDefaultBindingMode("OneWay");
            this.getView().setModel(oDeviceModel, "device");

            // Initialize models
            this._initModels();
            
            // Check admin authorization
            this._checkAdminAuthorization();
            
            // Load saved custom columns
            this._loadCustomColumns();
            
            // Set initial data
            this._setInitialData();
            
            // Check time window
            this._checkTimeWindow();
        },

        /**
         * Initialize all JSON Models
         */
        _initModels: function () {
            // Input Model - For header input fields
            var inputModel = new JSONModel({
                MATNR: "",
                WERKS: "",
                CHARG: "",
                AUFNR: "",
                materialState: ValueState.None,
                plantState: ValueState.None,
                batchState: ValueState.None,
                materialStateText: "",
                plantStateText: "",
                batchStateText: "",
                processOrderAuto: false
            });
            this.getView().setModel(inputModel, "inputModel");

            // Table Model - For table data
            var tableModel = new JSONModel({
                rows: [],
                hasSelection: false,
                selectedRowIndex: -1
            });
            this.getView().setModel(tableModel, "tableModel");

            // Configuration Model
            var configModel = new JSONModel({
                isAdmin: false,
                userName: "",
                remainingTime: "",
                timerUrgency: "Normal",
                timerExpired: false,
                isSubmitted: false
            });
            this.getView().setModel(configModel, "configModel");

            // Column Configuration Model - Predefined Slots
            var columnConfig = new JSONModel({
                columns: [
                    { key: "Custom1", label: "", visible: false },
                    { key: "Custom2", label: "", visible: false },
                    { key: "Custom3", label: "", visible: false },
                    { key: "Custom4", label: "", visible: false },
                    { key: "Custom5", label: "", visible: false }
                ]
            });
            this.getView().setModel(columnConfig, "columnConfig");

            // Dropdown Model - For select options
            var dropdownModel = new JSONModel({
                breakdownTypes: [
                    { key: "CUT", text: this.getText("cutting") },
                    { key: "MEC", text: this.getText("mechanical") },
                    { key: "ELE", text: this.getText("electrical") }
                ],
                shifts: [
                    { key: "SHIFT_1", text: this.getText("shift1") },
                    { key: "SHIFT_2", text: this.getText("shift2") },
                    { key: "SHIFT_3", text: this.getText("shift3") }
                ]
            });
            this.getView().setModel(dropdownModel, "dropdownModel");

            // Time Check Model
            var timeModel = new JSONModel({
                isWithinWindow: true,
                lastGRTime: null,
                timeRemaining: 240
            });
            this.getView().setModel(timeModel, "timeCheck");
        },

        /**
         * Set initial data for testing
         */
        _setInitialData: function () {
            var tableModel = this.getView().getModel("tableModel");
            var inputModel = this.getView().getModel("inputModel");

            // Set header fields
            inputModel.setProperty("/MATNR", "4000000090");
            inputModel.setProperty("/WERKS", "UN02");
            inputModel.setProperty("/CHARG", "BATCH-20260220-A");
            inputModel.setProperty("/AUFNR", "");
            inputModel.setProperty("/processOrderAuto", true);

            // Sample data
            var sampleRows = [
                {
                    lineNo: 1,
                    selected: false,
                    ZSKUGRCODECRS: "2000100012009",
                    ARBPL: "FILTU05",
                    ARBPL_DESC: "FILTU05 - Changeover",
                    WERKS: "UN02",
                    MENGE: "40000",
                    ZEQP_NO_DT: "2",
                    ZTOT_DT: "10",
                    ZTOT_PLANNED_DT: "18",
                    ZPL_DT: "30",
                    PRIORITY: "10",
                    ZEQP_BREAK_TOTAL: "14",
                    ZUTILITY_FAIL_DT: "2",
                    ZCUT_BLADE_DT: "4",
                    ZCHANGEOVER_DT: "6",
                    ZFILL_BULK_DT: "",
                    ZPM_STOCK_DT: "",
                    ZSHIFT: "SHIFT_1",
                    Custom1: "", Custom2: "", Custom3: "", Custom4: "", Custom5: ""
                },
                {
                    lineNo: 2,
                    selected: false,
                    ZSKUGRCODECRS: "2000100012009",
                    ARBPL: "FILTU06",
                    ARBPL_DESC: "FILTU06 - Packing",
                    WERKS: "UN02",
                    MENGE: "15000",
                    ZEQP_NO_DT: "1",
                    ZTOT_DT: "15",
                    ZTOT_PLANNED_DT: "20",
                    ZPL_DT: "40",
                    PRIORITY: "6",
                    ZEQP_BREAK_TOTAL: "10",
                    ZUTILITY_FAIL_DT: "1",
                    ZCUT_BLADE_DT: "3",
                    ZCHANGEOVER_DT: "4",
                    ZFILL_BULK_DT: "2",
                    ZPM_STOCK_DT: "1",
                    ZSHIFT: "SHIFT_1",
                    Custom1: "", Custom2: "", Custom3: "", Custom4: "", Custom5: ""
                },
                {
                    lineNo: 3,
                    selected: false,
                    ZSKUGRCODECRS: "2000100012009",
                    ARBPL: "FILTU08",
                    ARBPL_DESC: "FILTU08 - Filling",
                    WERKS: "UN02",
                    MENGE: "45000",
                    ZEQP_NO_DT: "3",
                    ZTOT_DT: "25",
                    ZTOT_PLANNED_DT: "29",
                    ZPL_DT: "23",
                    PRIORITY: "8",
                    ZEQP_BREAK_TOTAL: "18",
                    ZUTILITY_FAIL_DT: "3",
                    ZCUT_BLADE_DT: "4",
                    ZCHANGEOVER_DT: "5",
                    ZFILL_BULK_DT: "1",
                    ZPM_STOCK_DT: "2",
                    ZSHIFT: "SHIFT_1",
                    Custom1: "", Custom2: "", Custom3: "", Custom4: "", Custom5: ""
                }
            ];

            tableModel.setProperty("/rows", sampleRows);
            tableModel.setProperty("/hasSelection", false);
            tableModel.setProperty("/selectedRowIndex", -1);
        },

        /**
         * Check if current user is admin
         */
        _checkAdminAuthorization: function () {
            var that = this;
            
            // Simulate backend call to check admin authorization
            setTimeout(function () {
                var configModel = that.getView().getModel("configModel");
                
                // Mock admin check - Replace with actual authorization check
                var isAdmin = true; // Set to true for testing
                
                configModel.setProperty("/isAdmin", isAdmin);
                configModel.setProperty("/userName", "TEST_USER");
                
                if (isAdmin) {
                    console.log("Admin mode enabled - Column management available");
                }
            }, 100);
        },

        /**
         * Load saved custom columns from localStorage
         */
        _loadCustomColumns: function () {
            var columnConfig = this.getView().getModel("columnConfig");
            var savedColumns = localStorage.getItem("zmc_slot_columns");
            
            if (savedColumns) {
                try {
                    columnConfig.setData(JSON.parse(savedColumns));
                } catch (e) {
                    console.log("Error loading columns:", e);
                }
            }
        },

        /**
         * Save custom columns to localStorage
         */
        _saveCustomColumns: function () {
            var columnConfig = this.getView().getModel("columnConfig");
            localStorage.setItem("zmc_slot_columns", JSON.stringify(columnConfig.getData()));
        },

        /**
         * Delete/Hide a custom column slot
         */
        _deleteCustomColumn: function (sKey) {
            var that = this;
            var columnConfig = this.getView().getModel("columnConfig");
            var aColumns = columnConfig.getProperty("/columns");
            
            MessageBox.confirm(this.getText("confirmDeleteColumn"), {
                title: "Confirm Delete",
                onClose: function (sAction) {
                    if (sAction === MessageBox.Action.OK) {
                        var oCol = aColumns.find(c => c.key === sKey);
                        if (oCol) {
                            oCol.visible = false;
                            oCol.label = "";
                            columnConfig.refresh(true);
                            that._saveCustomColumns();
                            
                            // Clear values in all rows for this slot
                            var tableModel = that.getView().getModel("tableModel");
                            var rows = tableModel.getProperty("/rows") || [];
                            rows.forEach(function (row) {
                                row[sKey] = "";
                            });
                            tableModel.refresh(true);
                            
                            MessageToast.show(that.getText("columnDeletedSuccess"));
                        }
                    }
                }
            });
        },

        /**
         * Open column management dialog
         */
        onManageColumns: function () {
            var that = this;
            var configModel = this.getView().getModel("configModel");
            
            // Check if user is admin
            if (!configModel.getProperty("/isAdmin")) {
                MessageBox.warning(this.getText("adminOnlyWarning"));
                return;
            }
            
            // Create dialog if not exists
            if (!this._columnDialog) {
                this._columnDialog = new Dialog({
                    title: "Manage Custom Columns",
                    contentWidth: "500px",
                    contentHeight: "500px",
                    resizable: true,
                    draggable: true,
                    class: "zmcColumnDialog",
                    buttons: [
                        new Button({
                            text: "Add New Column",
                            icon: "sap-icon://add",
                            type: "Accept",
                            press: function () {
                                that._openAddColumnDialog();
                            }
                        }),
                        new Button({
                            text: "Close",
                            press: function () {
                                that._columnDialog.close();
                            }
                        })
                    ]
                });
                
                this.getView().addDependent(this._columnDialog);
            }
            
            // Update content
            this._updateColumnList();
            
            this._columnDialog.open();
        },

        /**
         * Update column list in dialog
         */
        _updateColumnList: function () {
            var that = this;
            var columnConfig = this.getView().getModel("columnConfig");
            var aColumns = columnConfig.getProperty("/columns");
            var visibleColumns = aColumns.filter(c => c.visible);
            
            var oVBox = new VBox({ width: "100%" });
            
            if (visibleColumns.length === 0) {
                oVBox.addItem(new Text({
                    text: "No custom columns active. Click 'Add New Column' to use a slot.",
                    textAlign: "Center",
                    class: "zmcColumnMeta"
                }));
            } else {
                visibleColumns.forEach(function (col, index) {
                    var oListItem = new HBox({
                        justifyContent: "SpaceBetween",
                        alignItems: "Center",
                        width: "100%",
                        class: "zmcColumnListItem"
                    });
                    
                    var oInfo = new VBox({
                        items: [
                            new Text({ text: col.label, class: "zmcColumnName" }),
                            new Text({ text: "Slot: " + col.key, class: "zmcColumnMeta" })
                        ]
                    });
                    
                    var oButtonBox = new HBox({
                        items: [
                            new Button({
                                icon: "sap-icon://edit",
                                tooltip: "Rename",
                                type: "Transparent",
                                press: function () {
                                    that._openRenameDialog(col.key);
                                }
                            }),
                            new Button({
                                icon: "sap-icon://delete",
                                tooltip: "Remove",
                                type: "Transparent",
                                press: function () {
                                    that._deleteCustomColumn(col.key);
                                    that._updateColumnList();
                                }
                            })
                        ]
                    });
                    
                    oListItem.addItem(oInfo);
                    oListItem.addItem(oButtonBox);
                    oVBox.addItem(oListItem);
                });
            }
            
            var oScrollContainer = new ScrollContainer({
                height: "100%", width: "100%", vertical: true, content: [oVBox]
            });
            
            this._columnDialog.removeAllContent();
            this._columnDialog.addContent(oScrollContainer);
        },

        /**
         * Open Rename dialog
         */
        _openRenameDialog: function (sKey) {
            var that = this;
            var columnConfig = this.getView().getModel("columnConfig");
            var aColumns = columnConfig.getProperty("/columns");
            var oCol = aColumns.find(c => c.key === sKey);

            var oInput = new Input({ value: oCol.label });
            var oDialog = new Dialog({
                title: "Rename Column",
                content: [oInput],
                beginButton: new Button({
                    text: "Save",
                    press: function () {
                        oCol.label = oInput.getValue();
                        columnConfig.refresh(true);
                        that._saveCustomColumns();
                        oDialog.close();
                        that._updateColumnList();
                    }
                }),
                endButton: new Button({
                    text: "Cancel",
                    press: function () { oDialog.close(); }
                })
            });
            oDialog.open();
        },

        /**
         * Mobile row expand/collapse toggle (triggered by arrow Icon press only)
         * Walks up the parent chain from the Icon to find the ColumnListItem context.
         */
        onToggleMobileRow: function (oEvent) {
            var oSource = oEvent.getSource();

            // Walk up from Icon → HBox → HBox → ColumnListItem to get row context
            var oControl = oSource;
            var oContext = null;
            while (oControl) {
                oContext = oControl.getBindingContext("tableModel");
                if (oContext) break;
                oControl = oControl.getParent ? oControl.getParent() : null;
            }

            if (oContext) {
                var bExpanded = !!oContext.getProperty("expanded");
                oContext.getModel().setProperty(oContext.getPath() + "/expanded", !bExpanded);
            }
        },


        /**
         * Open add column dialog
         */
        _openAddColumnDialog: function () {
            var that = this;
            var oInput = new Input({ placeholder: "Enter Column Name" });
            
            var oDialog = new Dialog({
                title: "Add Column to Slot",
                content: [oInput],
                beginButton: new Button({
                    text: "Add",
                    press: function () {
                        var sName = oInput.getValue();
                        if (!sName) {
                            MessageToast.show("Name is required");
                            return;
                        }
                        that._addNewColumn(sName);
                        oDialog.close();
                    }
                }),
                endButton: new Button({
                    text: "Cancel",
                    press: function () { oDialog.close(); }
                })
            });
            oDialog.open();
        },

        /**
         * Assign name to next available slot
         */
        _addNewColumn: function (sName) {
            var columnConfig = this.getView().getModel("columnConfig");
            var aColumns = columnConfig.getProperty("/columns");
            
            var oFreeSlot = aColumns.find(c => !c.visible);
            
            if (!oFreeSlot) {
                MessageBox.error("No free custom slots available (max 5).");
                return;
            }
            
            oFreeSlot.visible = true;
            oFreeSlot.label = sName;
            
            columnConfig.refresh(true);
            this._saveCustomColumns();
            this._updateColumnList();
            
            MessageToast.show("Column added to slot " + oFreeSlot.key);
        },

        /**
         * Keep lineNo in sync with row order
         */
        _renumberRows: function (rows) {
            rows.forEach(function (row, idx) {
                row.lineNo = idx + 1;
            });
            return rows;
        },

        /**
         * Auto-fetch defaults for read-only columns
         */
        _getAutoFetchedDefaults: function (rowIndex) {
            var inputModel = this.getView().getModel("inputModel");
            var plant = (inputModel && inputModel.getProperty("/WERKS")) || "UN02";
            var material = (inputModel && inputModel.getProperty("/MATNR")) || "2000100012009";
            var basePlanned = 18 + rowIndex;

            return {
                ZSKUGRCODECRS: material,
                WERKS: plant,
                ZTOT_PLANNED_DT: String(basePlanned),
                ZPL_DT: String(basePlanned + 10),
                ZSHIFT: "SHIFT_1"
            };
        },

        /**
         * Handle checkbox selection in row
         */
        onRowCheckboxSelect: function (oEvent) {
            var oSource = oEvent.getSource();
            var bSelected;
            var oContext;
            
            // Handle both sap.m.Table (Mobile) and CheckBox (Desktop)
            if (oEvent.getId() === "selectionChange" || (oSource.isA && oSource.isA("sap.m.Table"))) {
                var oListItem = oEvent.getParameter("listItem");
                if (!oListItem) return;
                bSelected = oListItem.getSelected();
                oContext = oListItem.getBindingContext("tableModel");
            } else if (oSource.getSelected) {
                bSelected = oSource.getSelected();
                oContext = oSource.getBindingContext("tableModel");
            } else {
                oContext = oSource.getBindingContext("tableModel");
                if (oContext) {
                    var oCurrentData = oContext.getObject();
                    bSelected = !oCurrentData.selected;
                }
            }
            
            if (!oContext) return;
            
            var tableModel = this.getView().getModel("tableModel");
            var rows = tableModel.getProperty("/rows");
            var iIndex = parseInt(oContext.getPath().split("/").pop());
            
            // Single Selection: Uncheck others (Professional Grid behavior)
            rows.forEach(function (row, idx) {
                if (idx !== iIndex) {
                    row.selected = false;
                }
            });
            
            // Set current row state
            rows[iIndex].selected = bSelected;
            
            // Update models
            tableModel.setProperty("/rows", rows);
            tableModel.refresh(true);
            
            // Activate/Deactivate action buttons based on selection
            tableModel.setProperty("/hasSelection", bSelected);
            tableModel.setProperty("/selectedRowIndex", bSelected ? iIndex : -1);
            
            // Cleanup standard table selection highlights if triggered from elsewhere
            var oTable = this.getView().byId("downtimeTable");
            if (oTable && oSource !== oTable) {
                oTable.clearSelection();
            }
            
            this._updateSelectedCount();
        },

        /**
         * Toggle expanded state of mobile card
         */
        onToggleCardDetails: function (oEvent) {
            var oSource = oEvent.getSource();
            var oContext = oSource.getBindingContext("tableModel");
            var tableModel = this.getView().getModel("tableModel");
            
            // Toggle the 'expanded' property
            var bCurrentExpanded = oContext.getProperty("expanded") || false;
            tableModel.setProperty("expanded", !bCurrentExpanded, oContext);
            
            // Single Expansion Logic: Close others (Optional, usually better for mobile)
            var rows = tableModel.getProperty("/rows");
            var currentPath = oContext.getPath();
            rows.forEach(function(row, idx) {
                var path = "/rows/" + idx;
                if (path !== currentPath) {
                    tableModel.setProperty("expanded", false, oContext.getModel().getContext(path));
                }
            });
            
            tableModel.refresh(true);
        },

        /**
         * Update selected row count display
         */
        _updateSelectedCount: function () {
            var tableModel = this.getView().getModel("tableModel");
            var rows = tableModel.getProperty("/rows") || [];
            var selectedCount = rows.filter(function (row) {
                return row.selected === true;
            }).length;
            
            console.log("Selected rows: " + selectedCount);
        },

        /**
         * Get selected row index
         */
        _getSelectedRowIndex: function () {
            var tableModel = this.getView().getModel("tableModel");
            var rows = tableModel.getProperty("/rows") || [];
            for (var i = 0; i < rows.length; i++) {
                if (rows[i].selected === true) {
                    return i;
                }
            }
            return -1;
        },

        /**
         * ADD NEW ROW
         */
        onAddRow: function () {
            var that = this;
            var tableModel = this.getView().getModel("tableModel");
            var configModel = this.getView().getModel("configModel");
            
            // Check if header fields are filled
            if (!this._validateHeaderFields()) {
                MessageBox.warning(this.getText("fillRequiredFields"));
                return;
            }
            
            // Check time window
            if (!this._checkTimeWindowForEntry()) {
                MessageBox.warning(this.getText("timeWindowExpiredWarning"));
                return;
            }
            
            // Get current rows
            var rows = tableModel.getProperty("/rows");
            if (!rows) {
                rows = [];
            }
            
            // Uncheck all existing rows
            rows.forEach(function (row) {
                row.selected = false;
            });
            
            // Get auto-fetched values
            var autoVals = this._getAutoFetchedDefaults(rows.length);
            
            // Create new row
            var newRow = {
                lineNo: rows.length + 1,
                selected: false,
                ZSKUGRCODECRS: autoVals.ZSKUGRCODECRS,
                ARBPL: "",
                ARBPL_DESC: "",
                WERKS: autoVals.WERKS,
                MENGE: "",
                ZEQP_NO_DT: "",
                ZTOT_DT: "",
                ZTOT_PLANNED_DT: autoVals.ZTOT_PLANNED_DT,
                ZPL_DT: autoVals.ZPL_DT,
                PRIORITY: "",
                ZEQP_BREAK_TOTAL: "",
                ZUTILITY_FAIL_DT: "",
                ZCUT_BLADE_DT: "",
                ZCHANGEOVER_DT: "",
                ZFILL_BULK_DT: "",
                ZPM_STOCK_DT: "",
                ZSHIFT: autoVals.ZSHIFT,
                Custom1: "", Custom2: "", Custom3: "", Custom4: "", Custom5: ""
            };
            
            // Add row
            rows.push(newRow);
            
            // Renumber
            rows = this._renumberRows(rows);
            
            // Update model
            tableModel.setProperty("/rows", rows);
            tableModel.refresh(true);
            
            // Refresh table
            var oTable = this.getView().byId("downtimeTable");
            if (oTable) {
                oTable.clearSelection();
            }
            
            tableModel.setProperty("/hasSelection", false);
            tableModel.setProperty("/selectedRowIndex", -1);
            
            MessageToast.show(this.getText("rowAddedSuccess", [newRow.lineNo]));
        },

        /**
         * Validate header fields
         */
        _validateHeaderFields: function () {
            var inputModel = this.getView().getModel("inputModel");
            var material = inputModel.getProperty("/MATNR");
            var plant = inputModel.getProperty("/WERKS");
            var batch = inputModel.getProperty("/CHARG");
            
            return material && plant && batch;
        },

        /**
         * Material field change handler
         */
        onMaterialChange: function (oEvent) {
            var sValue = oEvent.getParameter("value");
            var inputModel = this.getView().getModel("inputModel");
            
            if (sValue && !this._isValidMaterialType(sValue)) {
                inputModel.setProperty("/materialState", ValueState.Error);
                inputModel.setProperty("/materialStateText", "Material must be type FERT or FRT2");
            } else {
                inputModel.setProperty("/materialState", ValueState.None);
                inputModel.setProperty("/materialStateText", "");
                this._fetchProcessOrder();
            }
        },

        /**
         * Plant field change handler
         */
        onPlantChange: function (oEvent) {
            var sValue = oEvent.getParameter("value");
            var inputModel = this.getView().getModel("inputModel");
            
            if (sValue && !this._isValidPlant(sValue)) {
                inputModel.setProperty("/plantState", ValueState.Error);
                inputModel.setProperty("/plantStateText", "Invalid Plant");
            } else {
                inputModel.setProperty("/plantState", ValueState.None);
                inputModel.setProperty("/plantStateText", "");
                this._updatePlantInAllRows(sValue);
                this._fetchResources();
            }
        },

        /**
         * Update plant in all existing rows
         */
        _updatePlantInAllRows: function (plant) {
            var tableModel = this.getView().getModel("tableModel");
            var rows = tableModel.getProperty("/rows") || [];
            
            rows.forEach(function (row) {
                row.WERKS = plant;
            });
            
            tableModel.setProperty("/rows", rows);
            tableModel.refresh(true);
            
            var oTable = this.getView().byId("downtimeTable");
        },

        /**
         * Batch field change handler
         */
        onBatchChange: function (oEvent) {
            var sValue = oEvent.getParameter("value");
            var inputModel = this.getView().getModel("inputModel");
            
            if (sValue) {
                inputModel.setProperty("/batchState", ValueState.None);
                inputModel.setProperty("/batchStateText", "");
                this._fetchProcessOrder();
            } else {
                inputModel.setProperty("/batchState", ValueState.Error);
                inputModel.setProperty("/batchStateText", "Batch is required");
            }
        },

        /**
         * Fetch Process Order
         */
        _fetchProcessOrder: function () {
            var inputModel = this.getView().getModel("inputModel");
            var material = inputModel.getProperty("/MATNR");
            var plant = inputModel.getProperty("/WERKS");
            var batch = inputModel.getProperty("/CHARG");
            
            if (!material || !plant || !batch) {
                return;
            }

            inputModel.setProperty("/AUFNR", "PO-200010045");
            inputModel.setProperty("/processOrderAuto", true);
            this._fetchResources();
        },

        /**
         * Fetch Resources
         */
        _fetchResources: function () {
            // Mock implementation
        },

        /**
         * Change selected row
         */
        onChangeRow: function () {
            var tableModel = this.getView().getModel("tableModel");
            var selectedIndex = this._getSelectedRowIndex();
            
            if (selectedIndex === -1) {
                MessageBox.warning(this.getText("selectRowEdit"));
                return;
            }
            
            MessageBox.information(this.getText("editModeRow", [selectedIndex + 1]), {
                title: "Edit Row"
            });
        },

        /**
         * Delete selected row
         */
        onDeleteRow: function () {
            var that = this;
            var tableModel = this.getView().getModel("tableModel");
            var selectedIndex = this._getSelectedRowIndex();
            
            if (selectedIndex === -1) {
                MessageBox.warning(this.getText("selectRowDelete"));
                return;
            }
            
            MessageBox.confirm(this.getText("confirmDeleteRow", [selectedIndex + 1]), {
                title: "Confirm Delete",
                onClose: function (sAction) {
                    if (sAction === MessageBox.Action.OK) {
                        var rows = tableModel.getProperty("/rows");
                        rows.splice(selectedIndex, 1);
                        rows = that._renumberRows(rows);
                        
                        tableModel.setProperty("/rows", rows);
                        tableModel.setProperty("/hasSelection", false);
                        tableModel.setProperty("/selectedRowIndex", -1);
                        tableModel.refresh(true);
                        
                        var oTable = that.getView().byId("downtimeTable");
                        if (oTable) {
                            oTable.clearSelection();
                        }
                        
                        MessageToast.show(that.getText("rowDeletedSuccess"));
                    }
                }
            });
        },

        /**
         * Check time window and start countdown timer
         */
        _checkTimeWindow: function () {
            var that = this;
            var configModel = this.getView().getModel("configModel");
            
            // For Demo: Set Last GR Time to 3 hours and 30 minutes ago
            // So we have ~30 minutes left to show the countdown
            var now = new Date();
            var lastGRTime = new Date(now.getTime() - (3.5 * 60 * 60 * 1000));
            var expiryTime = new Date(lastGRTime.getTime() + (4 * 60 * 60 * 1000));
            
            // Clear any existing timer
            if (this._timerInterval) {
                clearInterval(this._timerInterval);
            }
            
            // Start the interval
            this._timerInterval = setInterval(function() {
                var currentTime = new Date();
                var diff = expiryTime.getTime() - currentTime.getTime();
                
                if (diff <= 0) {
                    // Time Expired
                    clearInterval(that._timerInterval);
                    configModel.setProperty("/remainingTime", "00:00:00");
                    configModel.setProperty("/timerUrgency", "Critical");
                    configModel.setProperty("/timerExpired", true);
                    
                    // Show message once
                    if (!that._expiryMessageShown) {
                        MessageBox.error(that.getText("entryWindowClosedError"));
                        that._expiryMessageShown = true;
                    }
                    return;
                }
                
                // Format time: HH:MM:SS
                var hours = Math.floor(diff / (1000 * 60 * 60));
                var minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
                var seconds = Math.floor((diff % (1000 * 60)) / 1000);
                
                var sHours = hours.toString().padStart(2, '0');
                var sMinutes = minutes.toString().padStart(2, '0');
                var sSeconds = seconds.toString().padStart(2, '0');
                
                var timeString = sHours + ":" + sMinutes + ":" + sSeconds;
                configModel.setProperty("/remainingTime", timeString);
                
                // Urgency Logic
                if (diff < (15 * 60 * 1000)) { // 15 mins
                    configModel.setProperty("/timerUrgency", "Critical");
                } else if (diff < (60 * 60 * 1000)) { // 1 hour
                    configModel.setProperty("/timerUrgency", "Urgent");
                } else {
                    configModel.setProperty("/timerUrgency", "Normal");
                }
            }, 1000);
        },

        onExit: function () {
            if (this._timerInterval) {
                clearInterval(this._timerInterval);
            }
        },

        /**
         * Validation helpers
         */
        _isValidMaterialType: function (material) {
            return true;
        },

        _isValidPlant: function (plant) {
            return true;
        },

        _checkTimeWindowForEntry: function () {
            var timeModel = this.getView().getModel("timeCheck");
            return timeModel.getProperty("/isWithinWindow");
        },

        /**
         * Value help handlers
         */
        onMaterialValueHelp: function (oEvent) {
            MessageBox.information(this.getText("materialSearchHelp"), {
                title: "Material Search"
            });
        },

        onPlantValueHelp: function (oEvent) {
            MessageBox.information(this.getText("plantSearchHelp"), {
                title: "Plant Search"
            });
        },

        /**
         * Table input field handlers
         */
        onQuantityChange: function (oEvent) {
            // Handle quantity change
        },

        onEqpBreakdownChange: function (oEvent) {
            // Handle breakdown change
        },

        onTotDownTimeChange: function (oEvent) {
            // Handle downtime change
        },

        /**
         * Submit data
         */
        onSubmit: function () {
            var that = this;
            var tableModel = this.getView().getModel("tableModel");
            
            if (!this._validateHeaderFields()) {
                MessageBox.error(this.getText("fillAllRequired"));
                return;
            }
            
            var rows = tableModel.getProperty("/rows");
            if (!rows || rows.length === 0) {
                MessageBox.warning(this.getText("addAtLeastOneRow"));
                return;
            }
            
            MessageBox.confirm(this.getText("confirmSaveRows", [rows.length]), {
                title: "Confirm Save",
                onClose: function (sAction) {
                    if (sAction === MessageBox.Action.OK) {
                        that._saveToDatabase();
                    }
                }
            });
        },

        /**
         * Final Submit by User
         */
        onFinalSubmit: function () {
            if (!this._validateHeaderFields()) {
                MessageBox.error(this.getText("fillAllRequired"));
                return;
            }

            var tableModel = this.getView().getModel("tableModel");
            var rows = tableModel.getProperty("/rows");
            if (!rows || rows.length === 0) {
                MessageBox.warning(this.getText("addAtLeastOneRow"));
                return;
            }

            // Check time window
            if (!this._checkTimeWindowForEntry()) {
                MessageBox.warning(this.getText("timeWindowExpiredWarning"));
                return;
            }

            MessageBox.confirm(this.getText("confirmSubmit"), {
                title: "Final Submit",
                onClose: function (sAction) {
                    if (sAction === MessageBox.Action.OK) {
                        this._performFinalSubmit();
                    }
                }.bind(this)
            });
        },

        /**
         * Perform final submission action
         */
        _performFinalSubmit: function () {
            sap.ui.core.BusyIndicator.show(0);
            
            // Simulate OData call
            setTimeout(function () {
                sap.ui.core.BusyIndicator.hide();
                this.getView().getModel("configModel").setProperty("/isSubmitted", true);
                
                MessageBox.success(this.getText("submitSuccess"), {
                    title: "Submitted"
                });
            }.bind(this), 2000);
        },
        /**
         * Save data to backend
         */
        _saveToDatabase: function () {
            sap.ui.core.BusyIndicator.show(0);
            
            setTimeout(function () {
                sap.ui.core.BusyIndicator.hide();
                MessageBox.success(this.getText("saveSuccess"), {
                    onClose: function () {
                        MessageToast.show(this.getText("transactionComplete"));
                    }.bind(this)
                });
            }.bind(this), 1500);
        },

        /**
         * Cancel and reset
         */
        onCancel: function () {
            MessageBox.confirm(this.getText("confirmDiscard"), {
                title: "Confirm Cancel",
                onClose: function (sAction) {
                    if (sAction === MessageBox.Action.OK) {
                        this._initModels();
                        this._setInitialData();
                        this.getView().getModel("configModel").setProperty("/isSubmitted", false);
                        MessageToast.show(this.getText("changesDiscarded"));
                    }
                }.bind(this)
            });
        },

        /**
         * Refresh data
         */
        onRefresh: function () {
            MessageToast.show(this.getText("refreshingData"));
            this._fetchProcessOrder();
        },

        /**
         * Help press handler
         */
        onHelpPress: function () {
            MessageBox.information(
                "• Custom columns are saved per user", {
                title: "Help"
            });
        },


    });
});