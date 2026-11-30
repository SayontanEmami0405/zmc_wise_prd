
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
    "sap/ui/Device",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/m/SelectDialog",
    "sap/m/StandardListItem",
    "sap/m/Bar"
], function (Controller, JSONModel, MessageBox, MessageToast, ValueState, Dialog, Input, Select, Item, Button, VBox, Label, MobileColumn, UITableColumn, Text, List, CustomListItem, HBox, SimpleForm, ScrollContainer, CheckBox, Device, Filter, FilterOperator, SelectDialog, StandardListItem, Bar) {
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
            this._syncDynamicColumns();
            this._initValueHelpCache();

            // 4-hour logic will be applied when user selects a Process Order
            // (do not use a periodic timer)

        },

        _initValueHelpCache: function () {
            this._vhData = {
                materials: null,
                plants: null
            };
        },

        _getODataModel: function () {
            return this.getOwnerComponent().getModel("odataModel");
        },

        _readEntitySet: function (sPath, aFilters, mUrlParameters) {
            var oModel = this._getODataModel();
            return new Promise(function (resolve, reject) {
                oModel.read(sPath, {
                    filters: aFilters || [],
                    urlParameters: mUrlParameters || {},
                    success: function (oData) {
                        var aResults = [];
                        if (oData && Array.isArray(oData.results)) {
                            aResults = oData.results;
                        } else if (oData && oData.d && Array.isArray(oData.d.results)) {
                            aResults = oData.d.results;
                        }
                        resolve(aResults);
                    },
                    error: reject
                });
            });
        },

        _readEntityByPath: function (sPath) {
            var oModel = this._getODataModel();
            return new Promise(function (resolve, reject) {
                oModel.read(sPath, {
                    success: resolve,
                    error: reject
                });
            });
        },

        _isSuperAdminFlag: function (vFlag) {
            return String(vFlag || "").toUpperCase() === "S";
        },

        _getBackendZflag: function (oData) {
            if (!oData) {
                return "";
            }
            return oData.Zflag || oData.ZFLAG || oData.zflag || "";
        },

        _setSuperAdminMode: function (bIsSuperAdmin) {
            this.getView().getModel("configModel").setProperty("/isSuperAdmin", !!bIsSuperAdmin);
        },

        _isSuperAdminMode: function (oRow) {
            var configModel = this.getView().getModel("configModel");
            return !!(configModel && configModel.getProperty("/isSuperAdmin")) ||
                this._isSuperAdminFlag(this._getBackendZflag(oRow));
        },

        /**
         * Initialize all JSON Models
         */
        _initModels: function () {
            // Input Model - For header input fields
            var inputModel = new JSONModel({
                Budat: "",
                MATNR: "",
                WERKS: "",
                CHARG: "",
                AUFNR: "",
                MAKTX: "",
                orderMengeLimit: 0,
                CRSSKU: "",
                KAPTPROG: "",
                isBatchMaterialEnabled: false,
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
                selectedRowIndex: -1,
                hasRows: false,
                overallOee: "0.00"
            });
            // Default JSONModel sizeLimit is 100, which silently truncates the
            // per-row PriorityOptions array (bound by the Priority In Other Line
            // ComboBox) whenever PrioritySet returns more than 100 rows.
            tableModel.setSizeLimit(10000);
            this.getView().setModel(tableModel, "tableModel");

            // Configuration Model
            var configModel = new JSONModel({
                isAdmin: false,
                userName: "",
                isSubmitted: false,
                isDynamicEditable: true,
                isSuperAdmin: false,
                hasExpiredRows: false,
                selectedRowExpired: false
            });
            this.getView().setModel(configModel, "configModel");

            // Column Configuration Model - Predefined Slots
            var columnConfig = new JSONModel({
                columns: [
                    { slotKey: "Custom1", key: "", label: "", visible: false, posnr: "" },
                    { slotKey: "Custom2", key: "", label: "", visible: false, posnr: "" },
                    { slotKey: "Custom3", key: "", label: "", visible: false, posnr: "" },
                    { slotKey: "Custom4", key: "", label: "", visible: false, posnr: "" },
                    { slotKey: "Custom5", key: "", label: "", visible: false, posnr: "" }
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
                ],
                priorityOptions: []
            });
            // Default JSONModel sizeLimit is 100, which was silently truncating
            // the Priority In Other Line dropdown when PrioritySet returned more rows.
            dropdownModel.setSizeLimit(10000);
            this.getView().setModel(dropdownModel, "dropdownModel");
        },

        /**
         * Set initial data for testing
         */
        _setInitialData: function () {
            var tableModel = this.getView().getModel("tableModel");
            var inputModel = this.getView().getModel("inputModel");

            // Set header fields
            inputModel.setProperty("/Budat", this._formatTodayYyyyMmDd());
            inputModel.setProperty("/MATNR", "");
            inputModel.setProperty("/WERKS", "");
            inputModel.setProperty("/CHARG", "");
            inputModel.setProperty("/AUFNR", "");
            inputModel.setProperty("/KAPTPROG", "");
            inputModel.setProperty("/orderMengeLimit", 0);
            inputModel.setProperty("/processOrderAuto", false);

            this.getView().getModel("configModel").setProperty("/isSuperAdmin", false);
            tableModel.setProperty("/rows", []);
            tableModel.setProperty("/hasSelection", false);
            tableModel.setProperty("/selectedRowIndex", -1);
            tableModel.setProperty("/hasRows", false);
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
         * Initialize custom columns (No longer loaded from localStorage, strictly backend-driven)
         */
        _loadCustomColumns: function () {
            var columnConfig = this.getView().getModel("columnConfig");
            // Always start with a clean slate
            columnConfig.setProperty("/columns", []);
        },

        /**
         * Save custom columns (No-op to prevent persisting to browser, backend-driven only)
         */
        _saveCustomColumns: function () {
            // No-op: Local storage persistence is disabled.
            // Columns are strictly transient and saved/loaded directly with the Process Order backend.
        },

        /**
         * Delete/Hide a custom column slot
         */
        _deleteCustomColumn: function (sKey) {
            var that = this;
            var columnConfig = this.getView().getModel("columnConfig");
            var aColumns = columnConfig.getProperty("/columns") || [];

            MessageBox.confirm(this.getText("confirmDeleteColumn"), {
                title: "Confirm Delete",
                onClose: function (sAction) {
                    if (sAction === MessageBox.Action.OK) {
                        var iColumnIndex = aColumns.findIndex(function (oColumn) {
                            return oColumn.key === sKey;
                        });

                        if (iColumnIndex > -1) {
                            var oRemovedColumn = aColumns[iColumnIndex];
                            aColumns[iColumnIndex] = {
                                slotKey: oRemovedColumn.slotKey,
                                key: "",
                                label: "",
                                visible: false,
                                posnr: ""
                            };
                            that._resequenceDynamicColumns(aColumns);
                            columnConfig.setProperty("/columns", aColumns);
                            that._saveCustomColumns();

                            // Clear the slot values from all rows.
                            var tableModel = that.getView().getModel("tableModel");
                            var rows = tableModel.getProperty("/rows") || [];
                            rows.forEach(function (row) {
                                row[oRemovedColumn.slotKey] = "";
                            });
                            tableModel.setProperty("/rows", rows);
                            tableModel.refresh(true);

                            that._syncDynamicColumns();
                            that._updateColumnList();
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
            var tableModel = this.getView().getModel("tableModel");

            // Check if user is admin
            if (!configModel.getProperty("/isAdmin") && !configModel.getProperty("/isSuperAdmin")) {
                MessageBox.warning(this.getText("adminOnlyWarning"));
                return;
            }

            if (!tableModel.getProperty("/hasRows")) {
                MessageBox.warning("Please load row data before managing columns.");
                return;
            }

            if (configModel.getProperty("/hasExpiredRows") && !configModel.getProperty("/isSuperAdmin")) {
                MessageBox.warning(this.getText ? this.getText("entryWindowClosedError") : "4 hours exceeded. Please contact admin.");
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
                            enabled: "{= ${tableModel>/hasRows} && !${configModel>/isSubmitted} && (${configModel>/isSuperAdmin} || !${configModel>/hasExpiredRows}) }",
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
            var aColumns = this._getVisibleDynamicColumns(columnConfig.getProperty("/columns") || []);

            var oVBox = new VBox({ width: "100%" });

            if (aColumns.length === 0) {
                oVBox.addItem(new Text({
                    text: "No custom columns active. Click 'Add New Column' to use a slot.",
                    textAlign: "Center",
                    class: "zmcColumnMeta"
                }));
            } else {
                aColumns.forEach(function (col) {
                    var oListItem = new HBox({
                        justifyContent: "SpaceBetween",
                        alignItems: "Center",
                        width: "100%",
                        class: "zmcColumnListItem"
                    });

                    var oInfo = new VBox({
                        items: [
                            new Text({ text: col.label, class: "zmcColumnName" }),
                            // new Text({ text: "Key: " + col.key + " | POSNR: " + col.posnr, class: "zmcColumnMeta" })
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
            var aColumns = columnConfig.getProperty("/columns") || [];
            var oCol = aColumns.find(function (c) { return c.key === sKey; });

            var oInput = new Input({ value: oCol.label });
            var oDialog = new Dialog({
                title: "Rename Column",
                content: [oInput],
                beginButton: new Button({
                    text: "Save",
                    press: function () {
                        var sNewLabel = oInput.getValue();
                        var aOtherColumns = that._getVisibleDynamicColumns(aColumns).filter(function (oColumn) {
                            return oColumn.slotKey !== oCol.slotKey;
                        });

                        oCol.key = that._createUniqueColumnKey(sNewLabel, aOtherColumns);
                        oCol.label = oInput.getValue();
                        columnConfig.setProperty("/columns", aColumns);
                        that._saveCustomColumns();
                        that._syncDynamicColumns();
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
         * Open add column dialog
         */
        _openAddColumnDialog: function () {
            var that = this;
            var configModel = this.getView().getModel("configModel");
            var tableModel = this.getView().getModel("tableModel");

            if (!tableModel.getProperty("/hasRows")) {
                MessageBox.warning("Please load row data before adding columns.");
                return;
            }

            if (configModel.getProperty("/hasExpiredRows") && !configModel.getProperty("/isSuperAdmin")) {
                MessageBox.warning(this.getText ? this.getText("entryWindowClosedError") : "4 hours exceeded. Please contact admin.");
                return;
            }

            var oNameInput = new Input({
                placeholder: "Enter Field Name (e.g., Boiler)"
            });

            var oDialog = new Dialog({
                title: "Add New Dynamic Column",
                content: [
                    new VBox({
                        items: [
                            new Label({ text: "Name", labelFor: oNameInput, design: "Bold" }),
                            oNameInput
                        ],
                        class: "sapUiSmallMargin"
                    })
                ],
                beginButton: new Button({
                    text: "Add",
                    type: "Emphasized",
                    press: function () {
                        var sName = oNameInput.getValue();

                        if (!sName) {
                            MessageToast.show("Field Name is required");
                            oNameInput.setValueState("Error");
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

            this.getView().addDependent(oDialog);
            oDialog.open();
        },

        /**
         * Assign name to next available slot
         */
        _addNewColumn: function (sName) {
            var columnConfig = this.getView().getModel("columnConfig");
            var configModel = this.getView().getModel("configModel");
            var tableModel = this.getView().getModel("tableModel");
            var aColumns = columnConfig.getProperty("/columns") || [];
            var aVisibleColumns = this._getVisibleDynamicColumns(aColumns);
            var oFreeSlot = aColumns.find(function (oColumn) {
                return !oColumn.visible;
            });

            if (!tableModel.getProperty("/hasRows")) {
                MessageBox.warning("Please load row data before adding columns.");
                return;
            }

            if (configModel.getProperty("/hasExpiredRows") && !configModel.getProperty("/isSuperAdmin")) {
                MessageBox.warning(this.getText ? this.getText("entryWindowClosedError") : "4 hours exceeded. Please contact admin.");
                return;
            }

            if (!oFreeSlot) {
                oFreeSlot = {
                    slotKey: "Custom" + (aColumns.length + 1),
                    key: "",
                    label: "",
                    visible: false,
                    posnr: ""
                };
                aColumns.push(oFreeSlot);
            }

            oFreeSlot.key = this._createUniqueColumnKey(sName, aVisibleColumns);
            oFreeSlot.label = sName;
            oFreeSlot.visible = true;
            oFreeSlot.posnr = String((aVisibleColumns.length + 1) * 10);

            // Add the new field to all existing rows with empty cell values.
            var rows = tableModel.getProperty("/rows") || [];
            rows.forEach(function (row) {
                row[oFreeSlot.slotKey] = "";
            });

            // Persist and refresh from model binding.
            columnConfig.setProperty("/columns", aColumns);
            tableModel.setProperty("/rows", rows);
            tableModel.refresh(true);
            this._saveCustomColumns();
            this._updateColumnList();
            this._syncDynamicColumns();

            this._sendColumnDataToBackend(oFreeSlot.key, sName, oFreeSlot.posnr);
        },

        /**
         * Simulates sending dynamic column data to SAP Backend
         */
        _sendColumnDataToBackend: function (sKey, sFieldName, sPosnr) {
            MessageToast.show("Sending column to Backend: " + sFieldName);

            // Conceptually: This would be an OData create/update call
            /*
            this.getOwnerComponent().getModel().create("/CustomColumnSet", {
                Key: sKey,
                FieldName: sFieldName,
                Posnr: sPosnr
            }, {
                success: function() { console.log("Backend Success"); },
                error: function() { console.log("Backend Error"); }
            });
            */

            console.log("BACKEND PAYLOAD:", {
                TechnicalField: sKey,
                UserLabel: sFieldName,
                Posnr: sPosnr
            });
        },

        _createUniqueColumnKey: function (sLabel, aExistingColumns) {
            var sBaseKey = this._toSafeColumnKey(sLabel);
            var sKey = sBaseKey;
            var iSuffix = 1;

            while ((aExistingColumns || []).some(function (oColumn) {
                return oColumn.key === sKey;
            })) {
                sKey = sBaseKey + iSuffix;
                iSuffix += 1;
            }

            return sKey;
        },

        _toSafeColumnKey: function (sLabel) {
            var aParts = String(sLabel || "")
                .trim()
                .replace(/[^a-zA-Z0-9 ]+/g, " ")
                .split(/\s+/)
                .filter(Boolean);

            if (aParts.length === 0) {
                return "customColumn";
            }

            return aParts.map(function (sPart, iIndex) {
                var sLower = sPart.toLowerCase();
                return iIndex === 0
                    ? sLower
                    : sLower.charAt(0).toUpperCase() + sLower.slice(1);
            }).join("");
        },

        _resequenceDynamicColumns: function (aColumns) {
            this._getVisibleDynamicColumns(aColumns || []).forEach(function (oColumn, iIndex) {
                oColumn.posnr = String((iIndex + 1) * 10);
            });
        },

        _getVisibleDynamicColumns: function (aColumns) {
            return (aColumns || []).filter(function (oColumn) {
                return !!oColumn.visible;
            });
        },

        _syncDynamicColumns: function () {
            var oTable = this.getView().byId("downtimeTable");
            var columnConfig = this.getView().getModel("columnConfig");
            var aColumns = columnConfig.getProperty("/columns") || [];
            var tableModel = this.getView().getModel("tableModel");
            var rows = tableModel.getProperty("/rows") || [];

            rows.forEach(function (row) {
                if (row.editable === undefined) {
                    row.editable = false;
                }
                aColumns.forEach(function (oColumn) {
                    if (oColumn.slotKey && row[oColumn.slotKey] === undefined) {
                        row[oColumn.slotKey] = "";
                    }
                });
            });
            this._syncDynamicUI();
            tableModel.setProperty("/rows", rows);

            // CRITICAL: Re-bind the table rows to force the table to rebuild its internal 
            // row controls and acknowledge the newly added dynamic columns/templates.
            if (oTable) {
                var oBindingInfo = oTable.getBindingInfo("rows");
                if (oBindingInfo) {
                    oTable.bindRows(oBindingInfo);
                }
                oTable.invalidate();
            }
            this._updateDesktopTableScrollableWidth();
            // Ensure per-row time-window flags are computed whenever rows/columns are synced
            this._updateTimeWindowFlags();
        },

        _syncDynamicUI: function () {
            var oTable = this.getView().byId("downtimeTable");
            var oList = this.getView().byId("mobileTable");
            if (!oTable || !oList) return;

            var aColumns = this.getView().getModel("columnConfig").getProperty("/columns") || [];
            var aVisibleColumns = this._getVisibleDynamicColumns(aColumns);

            // 1. Desktop Table
            var aExistingCols = oTable.getColumns();
            aExistingCols.forEach(function (oCol) {
                if (oCol.data("isDynamic")) {
                    oTable.removeColumn(oCol);
                    oCol.destroy();
                }
            });

            aVisibleColumns.forEach(function (oColConfig) {
                // Connect each dynamic control to the view's lifecycle to ensure model access
                var oLabel = new sap.m.Label({
                    text: oColConfig.label || "Dynamic",
                    wrapping: true
                }).addStyleClass("zmcHeaderLabel");
                this.getView().addDependent(oLabel);

                var oInput = new sap.m.Input({
                    value: "{tableModel>" + oColConfig.slotKey + "}",
                    textAlign: "Begin",
                    width: "100%",
                    editable: "{= ${configModel>/isDynamicEditable} && !${configModel>/isSubmitted} && ${tableModel>editable} && !${tableModel>timeWindowExpired} }"
                }).addStyleClass("zmcTableInput");
                this.getView().addDependent(oInput);

                oInput.attachChange(this.onRowFieldChange, this);

                var oColumn = new sap.ui.table.Column({
                    width: "180px",
                    hAlign: "Begin",
                    resizable: false,
                    visible: true
                });

                oColumn.setLabel(oLabel);
                oColumn.setTemplate(oInput);
                oColumn.data("isDynamic", true);

                oTable.insertColumn(oColumn, oTable.getColumns().length);
            }.bind(this));

            // Force the table to acknowledge the structural change
            oTable.invalidate();

            // 2. Mobile List Template
            var oBindingInfo = oList.getBindingInfo("items");
            if (oBindingInfo && oBindingInfo.template) {
                var oTemplate = oBindingInfo.template;
                var oDynamicContainer = this._findControlByIdInTemplate(oTemplate, "mobileDynamicFieldsContainer");
                if (oDynamicContainer) {
                    oDynamicContainer.removeAllItems();
                    aVisibleColumns.forEach(function (oColConfig) {
                        var oVBox = new sap.m.VBox({ width: "100%" }).addStyleClass("sapUiSmallMarginBottom");
                        var oLabel = new sap.m.Label({ text: oColConfig.label }).addStyleClass("zmcMobileLbl");
                        var oInput = new sap.m.Input({
                            value: "{tableModel>" + oColConfig.slotKey + "}",
                            textAlign: "Begin",
                            width: "100%",
                            editable: "{= ${configModel>/isDynamicEditable} && !${configModel>/isSubmitted} && ${tableModel>editable} && !${tableModel>timeWindowExpired} }"
                        });
                        this.getView().addDependent(oLabel);
                        this.getView().addDependent(oInput);
                        oInput.attachChange(this.onRowFieldChange, this);
                        oVBox.addItem(oLabel);
                        oVBox.addItem(oInput);
                        oDynamicContainer.addItem(oVBox);
                    }.bind(this));

                    oList.bindItems(oBindingInfo);
                }
            }
        },

        _findControlByIdInTemplate: function (oControl, sLocalId) {
            if (!oControl) return null;
            var sId = oControl.getId();
            if (sId && sId.indexOf(sLocalId) !== -1) return oControl;
            var mAggregations = oControl.getMetadata().getAllAggregations();
            for (var sName in mAggregations) {
                var oAgg = oControl.getAggregation(sName);
                if (!oAgg) continue;
                if (Array.isArray(oAgg)) {
                    for (var i = 0; i < oAgg.length; i++) {
                        var oFound = this._findControlByIdInTemplate(oAgg[i], sLocalId);
                        if (oFound) return oFound;
                    }
                } else {
                    var oFound = this._findControlByIdInTemplate(oAgg, sLocalId);
                    if (oFound) return oFound;
                }
            }
            return null;
        },

        /**
         * Update per-row and global flags for the 4-hour time window.
         * - Adds `timeWindowExpired` boolean on each row in `tableModel>/rows`.
         * - Sets `configModel>/hasExpiredRows` true if any non-superadmin row exceeded 4 hours.
         * - Sets `configModel>/selectedRowExpired` for the currently selected row.
         */
        /**
         * Core logic to determine if a row is expired (> 4 hours).
         */
        _isRowExpired: function (oRow) {
            if (this._isSuperAdminMode(oRow)) {
                return false;
            }

            var dEntry = this._buildEntryDateTimeFromRow(oRow);
            if (!dEntry) {
                return false;
            }

            var now = new Date();
            var diffMs = now.getTime() - dEntry.getTime();
            var diffHours = diffMs / (1000 * 60 * 60);

            console.log("Timer Check - Entry:", dEntry.toLocaleString(), "Now:", now.toLocaleString(), "DiffHours:", diffHours.toFixed(2));

            return diffHours > 4;
        },

        _updateTimeWindowFlags: function () {
            var tableModel = this.getView().getModel("tableModel");
            var configModel = this.getView().getModel("configModel");
            var rows = tableModel.getProperty("/rows") || [];

            var anyExpired = false;
            var bIsSuperAdmin = !!configModel.getProperty("/isSuperAdmin");

            for (var i = 0; i < rows.length; i++) {
                var row = rows[i] || {};
                row.timeWindowExpired = this._isRowExpired(row);

                if (row.timeWindowExpired) {
                    anyExpired = true;
                    // Force non-editable if expired
                    row.editable = false;
                }
            }

            tableModel.setProperty("/rows", rows);

            var selIndex = tableModel.getProperty("/selectedRowIndex") || -1;
            var selExpired = false;
            if (selIndex > -1 && rows[selIndex]) {
                selExpired = !!rows[selIndex].timeWindowExpired;
            }

            configModel.setProperty("/hasExpiredRows", anyExpired);
            configModel.setProperty("/selectedRowExpired", selExpired);

            if (anyExpired && !bIsSuperAdmin) {
                try { this._showTimeExpiredDialog(); } catch (e) { /* ignore */ }
            }
        },

        /**
         * Show a user-friendly dialog when any non-superadmin row has exceeded the 4-hour window.
         */
        _showTimeExpiredDialog: function () {
            var that = this;
            if (this._timeExpiredDialog) {
                this._timeExpiredDialog.open();
                return;
            }

            var sTitle = this.getText ? this.getText("timeRestriction") : "Time Restriction";
            var sMessage = this.getText ? this.getText("entryWindowClosedError") : "4 hours exceeded. Please contact admin.";

            this._timeExpiredDialog = new Dialog({
                title: sTitle,
                type: "Message",
                content: [
                    new Text({ text: sMessage })
                ],
                beginButton: new Button({
                    text: "Close",
                    press: function () {
                        that._timeExpiredDialog.close();
                    }
                }),
                afterClose: function () {
                    // keep dialog instance for reuse
                }
            });

            this.getView().addDependent(this._timeExpiredDialog);
            this._timeExpiredDialog.open();
        },

        _updateDesktopTableScrollableWidth: function () {
            var oTable = this.getView().byId("downtimeTable");
            var iMinWidth = 3320;
            var iTotalWidth = 0;

            if (!oTable) {
                return;
            }

            oTable.getColumns().forEach(function (oColumn) {
                var sWidth;
                var iWidth;

                if (!oColumn.getVisible || !oColumn.getVisible()) {
                    return;
                }

                sWidth = oColumn.getWidth ? oColumn.getWidth() : "";
                iWidth = parseInt(sWidth, 10);

                if (!isNaN(iWidth) && iWidth > 0) {
                    iTotalWidth += iWidth;
                }
            });

            // Keep baseline width, but expand when dynamic columns increase visible width.
            oTable.setWidth(Math.max(iMinWidth, iTotalWidth) + "px");
        },

        /**
         * Created-time stamp + IDs from RowSet (OData may expose mixed casing).
         */
        _normalizeODataTimeDuration: function (vValue) {
            if (typeof vValue === "object" && vValue !== null && vValue.ms !== undefined) {
                var totalSeconds = Math.floor(vValue.ms / 1000);
                var h = String(Math.floor(totalSeconds / 3600)).padStart(2, "0");
                var m = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, "0");
                var sec = String(totalSeconds % 60).padStart(2, "0");
                return "PT" + h + "H" + m + "M" + sec + "S";
            }

            var s = String(vValue == null ? "" : vValue).trim();
            if (!s) {
                return "";
            }

            // Already in OData Edm.Time duration format (e.g. PT18H37M34S)
            if (/^PT\d{1,2}H\d{1,2}M\d{1,2}S$/i.test(s)) {
                return s.toUpperCase();
            }

            // Fallback: HH:MM:SS or H:MM:SS -> PTxxHxxMxxS
            var m = s.match(/^(\d{1,2}):(\d{1,2}):(\d{1,2})$/);
            if (m) {
                return "PT" + m[1] + "H" + m[2] + "M" + m[3] + "S";
            }

            // Fallback: HH:MM -> PTxxHxxM0S
            m = s.match(/^(\d{1,2}):(\d{1,2})$/);
            if (m) {
                return "PT" + m[1] + "H" + m[2] + "M0S";
            }

            // Fallback: plain digits  hhmmss or hhmm or hhmms (5 digits)
            m = s.match(/^(\d{3,6})$/);
            if (m) {
                var digits = m[1];
                if (digits.length === 6) {
                    return "PT" + digits.slice(0, 2) + "H" + digits.slice(2, 4) + "M" + digits.slice(4, 6) + "S";
                }
                if (digits.length === 5) {
                    return "PT" + digits.slice(0, 1) + "H" + digits.slice(1, 3) + "M" + digits.slice(3, 5) + "S";
                }
                if (digits.length === 4) {
                    return "PT" + digits.slice(0, 2) + "H" + digits.slice(2, 4) + "M0S";
                }
                if (digits.length === 3) {
                    return "PT" + digits.slice(0, 1) + "H" + digits.slice(1, 3) + "M0S";
                }
            }

            return "";
        },

        _currentTimeAsHHMMSS: function () {
            var d = new Date();
            function pad(n) { return (n < 10 ? "0" : "") + n; }
            return pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds());
        },

        _getRowSetStampFields: function (o) {
            if (!o) {
                return { cputmMkpf: "", mosid: "", kapid: "" };
            }
            var vCputm = o.CputmMkpf;
            if (vCputm === undefined || vCputm === null) {
                vCputm = o.CputmMrkpf;
            }
            if (vCputm === undefined || vCputm === null) {
                vCputm = o.CputmMKPF;
            }
            if (vCputm === undefined || vCputm === null) {
                vCputm = o.CPUTM_MKPF;
            }
            if (vCputm === undefined || vCputm === null) {
                vCputm = o.CPUTM_MRKPF;
            }
            if (vCputm === undefined || vCputm === null) {
                vCputm = "";
            }
            var vMosid = o.Mosid;
            if (vMosid === undefined || vMosid === null) {
                vMosid = o.MOSID;
            }
            if (vMosid === undefined || vMosid === null) {
                vMosid = "";
            }
            var vKapid = o.Kapid;
            if (vKapid === undefined || vKapid === null) {
                vKapid = o.KAPID;
            }
            if (vKapid === undefined || vKapid === null) {
                vKapid = "";
            }
            return {
                cputmMkpf: this._normalizeODataTimeDuration(vCputm),
                mosid: String(vMosid),
                kapid: String(vKapid)
            };
        },

        _buildSubmissionRows: function () {
            var tableModel = this.getView().getModel("tableModel");
            var inputModel = this.getView().getModel("inputModel");
            var columnConfig = this.getView().getModel("columnConfig");

            var aColumns = this._getVisibleDynamicColumns(columnConfig.getProperty("/columns") || []);
            var rows = tableModel.getProperty("/rows") || [];

            function convertToODataDate(sDate) {
                if (!sDate) return null;

                var oDate = new Date(sDate);
                return "/Date(" + oDate.getTime() + ")/";
            }

            // Header data for injection
            var sMat = inputModel.getProperty("/MATNR");
            var sPlt = inputModel.getProperty("/WERKS");
            var sBat = inputModel.getProperty("/CHARG");
            var sOrd = inputModel.getProperty("/AUFNR");
            var sDate = inputModel.getProperty("/Budat");
            var sBudat = convertToODataDate(sDate);

            // If ANY row has Qty Multiple set to (1+1) or (N+29), every row's payload sends
            // QuanMul = "X" / "Y" respectively, even though the dropdown itself stays
            // per-row/visual-only in the UI. Mixing both options is blocked before this runs
            // (see _checkQuanMulMix), so at most one of these is ever true.
            var bAnyRowHasOnePlusOne = rows.some(function (row) {
                return row.QUAN_MUL === "(1+1)";
            });
            var bAnyRowHasNPlus29 = rows.some(function (row) {
                return row.QUAN_MUL === "(N+29)";
            });

            return rows.map(function (row, index) {
                var sItemPosnr = String((index + 1) * 10);
                var sArbpl = row.ARBPL || "";


                var oPayloadRow = {
                    "Matnr": sMat,
                    "Werks": sPlt,
                    "Aufnr": sOrd,
                    "Zflag": String(row.Zflag || ""),
                    "Charg": sBat || "",
                    "Arbpl": sArbpl,
                    // "Posnr": sItemPosnr,
                    // "Zskugrodecrs": row.ZSKUGRCODECRS || "",
                    // "ArbplDesc": row.ARBPL_DESC || "",
                    "Menge": String(row.MENGE || ""),
                    "QuanMul": bAnyRowHasOnePlusOne ? "X" : (bAnyRowHasNPlus29 ? "Y" : ""),
                    "ZeqpNoDt": String(row.ZEQP_NO_DT || ""),
                    "ZtotDt": String(row.ZTOT_DT || ""),
                    "ZbreakTime": String(parseFloat(row.ZBREAK_TIME) || 0),
                    "ZplTdt": String(parseFloat(row.ZBREAK_TIME) || 0),
                    // "ZplDt": String(row.ZPL_DT || ""),
                    "ZpriorityOl": String(row.PRIORITY || ""),
                    "ZpriorityOlUom": String(row.ZpriorityOlUom || ""),
                    "ZeqpBt": String(row.ZEQP_BREAK_TOTAL || ""),
                    "ZeqpFailure": String(row.ZUTILITY_FAIL_DT || ""),
                    "ZcuttingBlCh": String(row.ZCUT_BLADE_DT || ""),
                    "Zchangeovr": String(row.ZCHANGEOVER_DT || ""),
                    "ZfillBulk": String(row.ZFILL_BULK_DT || ""),
                    "ZpmStk": String(row.ZPM_STOCK_DT || ""),
                    "Padauer": 0,
                    "Kaptprog": String(row.Kaptprog || row.ZSHIFT || "A"),
                    "Budat": sBudat,
                    "CputmMkpf": this._normalizeODataTimeDuration(row.CPUTM_MKPF || this._currentTimeAsHHMMSS()),
                    "Mosid": String(row.MOSID || row.Mosid || ""),
                    "Kapid": String(row.KAPID || row.Kapid || ""),
                    "KtextUp": String(row.KTEXTUP || ""),
                    "Remarks": String(row.Remarks || ""),
                    "Oee": String(row.Oee || ""),
                    "ORDERNAV": []
                };

                // 2. Map Dynamic Columns into ORDERNAV
                aColumns.forEach(function (oColumn, colIndex) {
                    oPayloadRow.ORDERNAV.push({
                        "Matnr": sMat,
                        "Werks": sPlt,
                        "Aufnr": sOrd,
                        "Charg": sBat || "",
                        "Arbpl": sArbpl,
                        "Posnr": String(oColumn.posnr || ((colIndex + 1) * 10)),
                        "Fieldname": oColumn.label,
                        "Value": String(row[oColumn.slotKey] || ""),
                        "Budat": sBudat
                    });
                });

                return oPayloadRow;
            }.bind(this));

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
            var plant = (inputModel && inputModel.getProperty("/WERKS")) || "";
            var crssku = (inputModel && inputModel.getProperty("/CRSSKU")) || "";

            console.log("Auto-fetch Defaults - Crssku from model:", crssku);

            return {
                ZSKUGRCODECRS: crssku,
                WERKS: plant,
                ZTOT_PLANNED_DT: "0",
                ZPL_DT: "0",
                ZSHIFT: "SHIFT_1",
                ZBREAK_TIME: ""
            };
        },

        /**
         * Handle checkbox selection in row
         */
        onRowCheckboxSelect: function (oEvent) {
            var oSource = oEvent.getSource();
            var bSelected = false;
            var oContext = null;

            // Determine source of selection and binding context
            if (oEvent.getId && oEvent.getId() === "selectionChange") {
                var oListItem = oEvent.getParameter("listItem");
                if (!oListItem) return;
                bSelected = !!oListItem.getSelected();
                oContext = oListItem.getBindingContext("tableModel");
            } else if (oSource && oSource.isA && oSource.isA("sap.m.Table")) {
                // selectionChange from sap.m.Table
                var oListItem2 = oEvent.getParameter("listItem");
                if (!oListItem2) return;
                bSelected = !!oListItem2.getSelected();
                oContext = oListItem2.getBindingContext("tableModel");
            } else if (oSource && typeof oSource.getSelected === 'function') {
                bSelected = !!oSource.getSelected();
                oContext = oSource.getBindingContext("tableModel");
            } else {
                oContext = oSource ? oSource.getBindingContext("tableModel") : null;
                if (oContext) {
                    var oCurrentData = oContext.getObject();
                    bSelected = !oCurrentData.selected;
                }
            }

            if (!oContext) return;

            var tableModel = this.getView().getModel("tableModel");
            var rows = tableModel.getProperty("/rows") || [];
            var iIndex = parseInt(oContext.getPath().split("/").pop(), 10);
            if (isNaN(iIndex) || iIndex < 0 || iIndex >= rows.length) return;

            // Enforce single-selection: set selected only for this index
            rows.forEach(function (row, idx) {
                row.selected = (idx === iIndex) ? bSelected : false;
            });

            // Update models with explicit computed state
            tableModel.setProperty("/rows", rows);
            var iSelected = rows.findIndex(function (r) { return r && r.selected === true; });
            var bHasSelection = iSelected > -1;
            tableModel.setProperty("/hasSelection", bHasSelection);
            tableModel.setProperty("/selectedRowIndex", bHasSelection ? iSelected : -1);
            tableModel.refresh(true);

            // Cleanup standard table selection highlights if triggered from elsewhere
            var oTable = this.getView().byId("downtimeTable");
            if (oTable && oSource !== oTable) {
                oTable.clearSelection();
            }

            // Refresh time-window flags to keep UI enable/disable state in sync
            this._updateTimeWindowFlags();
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
            rows.forEach(function (row, idx) {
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

        onRemarkPress: function (oEvent) {
            var oSource = oEvent.getSource();
            var oContext = oSource.getBindingContext("tableModel");
            if (!oContext) return;

            var sPath = oContext.getPath();
            var tableModel = this.getView().getModel("tableModel");
            var oRow = tableModel.getProperty(sPath);
            var oConfigModel = this.getView().getModel("configModel");

            var bEditable = !oConfigModel.getProperty("/isSubmitted") && oRow.editable && !oRow.timeWindowExpired;

            if (!this._oRemarkDialog) {
                var oTextArea = new sap.m.TextArea({
                    value: "{dialogModel>/remark}",
                    maxLength: 100,
                    width: "100%",
                    rows: 4,
                    editable: "{dialogModel>/editable}"
                });

                this._oRemarkDialog = new sap.m.Dialog({
                    title: this.getText("remark") || "Remark",
                    contentWidth: "300px",
                    content: [oTextArea],
                    beginButton: new sap.m.Button({
                        text: "OK",
                        type: "Emphasized",
                        press: function () {
                            var oModel = this._oRemarkDialog.getModel("dialogModel");
                            var sRemark = oModel.getProperty("/remark");
                            var sBoundPath = oModel.getProperty("/path");

                            var tModel = this.getView().getModel("tableModel");
                            tModel.setProperty(sBoundPath + "/Remarks", sRemark);

                            this._oRemarkDialog.close();
                        }.bind(this)
                    }),
                    endButton: new sap.m.Button({
                        text: "Cancel",
                        press: function () {
                            this._oRemarkDialog.close();
                        }.bind(this)
                    })
                });

                var oDialogModel = new sap.ui.model.json.JSONModel();
                this._oRemarkDialog.setModel(oDialogModel, "dialogModel");
                this.getView().addDependent(this._oRemarkDialog);
            }

            var oDialogModel = this._oRemarkDialog.getModel("dialogModel");
            oDialogModel.setProperty("/remark", oRow.Remarks || "");
            oDialogModel.setProperty("/editable", bEditable);
            oDialogModel.setProperty("/path", sPath);

            this._oRemarkDialog.getBeginButton().setVisible(bEditable);
            if (!bEditable) {
                this._oRemarkDialog.getEndButton().setText("Close");
            } else {
                this._oRemarkDialog.getEndButton().setText("Cancel");
            }

            this._oRemarkDialog.open();
        },

        /**
         * Validate header fields
         */
        _validateHeaderFields: function () {
            var inputModel = this.getView().getModel("inputModel");
            var material = inputModel.getProperty("/MATNR");
            var plant = inputModel.getProperty("/WERKS");
            var batch = inputModel.getProperty("/CHARG");

            return !!(material && plant && batch && this._sapBudatFromModel());
        },

        _toNumberSafe: function (vValue) {
            var n = parseFloat(vValue);
            return isNaN(n) ? 0 : n;
        },

        // Qty used for OEE/production-time validation only; the displayed Qty field
        // and the value saved to the backend always stay as the user typed it.
        _getEffectiveQty: function (oRow) {
            var nQty = this._toNumberSafe(oRow && oRow.MENGE);
            if (oRow && oRow.QUAN_MUL === "(1+1)") {
                return nQty * 2;
            }
            if (oRow && oRow.QUAN_MUL === "(N+29)") {
                return nQty + 29;
            }
            return nQty;
        },

        _checkQuanMulMix: function (rows) {
            var bAnyOnePlusOne = (rows || []).some(function (row) { return row.QUAN_MUL === "(1+1)"; });
            var bAnyNPlus29 = (rows || []).some(function (row) { return row.QUAN_MUL === "(N+29)"; });
            return (bAnyOnePlusOne && bAnyNPlus29) ? "Select either (1+1) or (N+29), not both." : null;
        },

        _validateEqpBreakdown: function (oRow) {
            var nEqpNo = this._toNumberSafe(oRow.ZEQP_NO_DT);
            var nEqpTime = this._toNumberSafe(oRow.ZEQP_BREAK_TOTAL);

            var bHasEqpNo = (nEqpNo !== 0);
            var bHasEqpTime = (nEqpTime !== 0);

            return bHasEqpNo === bHasEqpTime;
        },

        _getTotalRowQuantity: function () {
            var rows = this.getView().getModel("tableModel").getProperty("/rows") || [];
            return rows.reduce(function (sum, row) {
                return sum + this._toNumberSafe(row && row.MENGE);
            }.bind(this), 0);
        },

        _updateRemainingQuantity: function () {
            var inputModel = this.getView().getModel("inputModel");
            var nAllowed = this._toNumberSafe(inputModel.getProperty("/orderMengeLimit"));
            var nTotal = this._getTotalRowQuantity();
            var nRemaining = nAllowed - nTotal;
            inputModel.setProperty("/remainingQty", nRemaining.toFixed(3));
            inputModel.setProperty("/qtyState", nRemaining < 0 ? "Error" : "None");
        },

        /**
         * Material field change handler
         */
        onMaterialPlantChange: function () {
            var inputModel = this.getView().getModel("inputModel");
            var matnr = inputModel.getProperty("/MATNR");
            var werks = inputModel.getProperty("/WERKS");

            console.log("Matnr:", matnr);
            console.log("Werks:", werks);

            // Reset dependent fields; they will be populated from Process Order selection.
            inputModel.setProperty("/AUFNR", "");
            inputModel.setProperty("/CHARG", "");
            inputModel.setProperty("/MATNR", "");
            inputModel.setProperty("/MAKTX", "");
            inputModel.setProperty("/KAPTPROG", "");
            inputModel.setProperty("/isBatchMaterialEnabled", false);
            this._setSuperAdminMode(false);
            this._orderSetCache = [];

            if (matnr) {
                var oModel = this._getODataModel();

                console.log("Fetching Material details (Crssku) using filters for Matnr:", matnr);
                oModel.read("/MaterialSet", {
                    filters: [new sap.ui.model.Filter("Matnr", "EQ", matnr)],
                    success: function (oData) {
                        console.log("Material details fetched successfully:", oData);
                        var sCrssku = "";
                        if (oData && oData.results && oData.results.length > 0) {
                            sCrssku = oData.results[0].Crssku;
                        }
                        console.log("Extracted Crssku:", sCrssku);
                        inputModel.setProperty("/CRSSKU", sCrssku || "");
                    },
                    error: function (oError) {
                        console.error("Failed to fetch Material details:", oError);
                        inputModel.setProperty("/CRSSKU", "");
                    }
                });
            }

            // Trigger downstream logic
            if (werks) {
                this._updatePlantInAllRows(werks);
                this._fetchResources();
                this._preloadOrderSetForPlant();
                this._callPrioritySet(werks);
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
                inputModel.setProperty("/AUFNR", "");
                inputModel.setProperty("/KAPTPROG", "");
            }
        },

        /**
         * Fetch Process Order
         */
        _fetchProcessOrder: function () {
            this._preloadOrderSetForPlant();
        },

        /**
         * Calendar day from inputModel Budat (yyyy-MM-dd) as a JavaScript Date at UTC midnight.
         * OData V2 model serializes Date in filters as /Date(milliseconds)/.
         */
        _sapBudatFromModel: function () {
            var s = this.getView().getModel("inputModel").getProperty("/Budat");
            if (!s || !String(s).trim()) {
                return null;
            }
            var a = String(s).trim().split("-");
            if (a.length !== 3) {
                return null;
            }
            var y = parseInt(a[0], 10);
            var m = parseInt(a[1], 10);
            var d = parseInt(a[2], 10);
            if (isNaN(y) || isNaN(m) || isNaN(d)) {
                return null;
            }
            return new Date(Date.UTC(y, m - 1, d, 0, 0, 0));
        },

        _parseBudatAny: function (vBudat) {
            if (!vBudat && vBudat !== 0) {
                return null;
            }
            if (vBudat instanceof Date) {
                // Use UTC components to build a "calendar date" that doesn't shift by timezone
                return new Date(vBudat.getUTCFullYear(), vBudat.getUTCMonth(), vBudat.getUTCDate(), 0, 0, 0, 0);
            }
            var s = String(vBudat).trim();

            // Normalize escaped OData date strings such as \/Date(123)\/ or \\\Date(123)\\\
            s = s.replace(/^\\+/, "").replace(/\\+$/, "");
            s = s.replace(/^\/+/, "").replace(/\+$/, "");

            var mOData = /^[\\\/]*Date\((\d+)\)[\\\/]*$/i.exec(s);
            if (mOData) {
                var dOData = new Date(parseInt(mOData[1], 10));
                // Extract UTC day/month/year to avoid day-jumping west of UTC
                return new Date(dOData.getUTCFullYear(), dOData.getUTCMonth(), dOData.getUTCDate(), 0, 0, 0, 0);
            }
            if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
                var a = s.split("-");
                return new Date(parseInt(a[0], 10), parseInt(a[1], 10) - 1, parseInt(a[2], 10), 0, 0, 0, 0);
            }
            if (/^\d{8}$/.test(s)) {
                return new Date(parseInt(s.slice(0, 4), 10), parseInt(s.slice(4, 6), 10) - 1, parseInt(s.slice(6, 8), 10), 0, 0, 0, 0);
            }
            var mDate = /^\d{1,2}[\.\-/]\d{1,2}[\.\-/]\d{4}$/.exec(s);
            if (mDate) {
                var parts = s.split(/[\.\-/]/);
                return new Date(parseInt(parts[2], 10), parseInt(parts[1], 10) - 1, parseInt(parts[0], 10), 0, 0, 0, 0);
            }
            var d = new Date(s);
            if (!isNaN(d.getTime())) {
                // For general date strings, extract components safely
                return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
            }
            return null;
        },

        _parseCputmDuration: function (vTime) {
            if (!vTime && vTime !== 0) {
                return null;
            }
            var s = "";

            // Handle Edm.Time object
            if (typeof vTime === "object" && vTime !== null && vTime.ms !== undefined) {
                var totalSeconds = Math.floor(vTime.ms / 1000);
                return {
                    h: Math.floor(totalSeconds / 3600),
                    min: Math.floor((totalSeconds % 3600) / 60),
                    sec: totalSeconds % 60
                };
            }

            s = String(vTime).trim();
            s = s.replace(/\\/g, "");

            // Standard OData duration format
            var m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i.exec(s);
            if (m) {
                return {
                    h: parseInt(m[1] || "0", 10),
                    min: parseInt(m[2] || "0", 10),
                    sec: parseInt(m[3] || "0", 10)
                };
            }

            // Fallback: HH:MM:SS or H:MM:SS
            m = s.match(/^(\d{1,2}):(\d{1,2}):(\d{1,2})$/);
            if (m) {
                return {
                    h: parseInt(m[1], 10),
                    min: parseInt(m[2], 10),
                    sec: parseInt(m[3], 10)
                };
            }

            // Fallback: HH:MM or H:MM
            m = s.match(/^(\d{1,2}):(\d{1,2})$/);
            if (m) {
                return {
                    h: parseInt(m[1], 10),
                    min: parseInt(m[2], 10),
                    sec: 0
                };
            }

            // Fallback: plain digits hhmmss or hhmm
            m = s.match(/^(\d{4,6})$/);
            if (m) {
                var digits = m[1];
                if (digits.length === 6) {
                    return {
                        h: parseInt(digits.slice(0, 2), 10),
                        min: parseInt(digits.slice(2, 4), 10),
                        sec: parseInt(digits.slice(4, 6), 10)
                    };
                }
                if (digits.length === 4) {
                    return {
                        h: parseInt(digits.slice(0, 2), 10),
                        min: parseInt(digits.slice(2, 4), 10),
                        sec: 0
                    };
                }
            }

            // Fallback: dotted time format like HH.MM.SS or H.MM.SS
            m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{1,2})$/);
            if (m) {
                return {
                    h: parseInt(m[1], 10),
                    min: parseInt(m[2], 10),
                    sec: parseInt(m[3], 10)
                };
            }

            return null;
        },

        _buildEntryDateTimeFromRow: function (oRow) {
            if (!oRow) { return null; }

            var vBudat = oRow.Budat || oRow.BUDAT || "";
            var dBudat = this._parseBudatAny(vBudat);
            if (!dBudat) {
                return null;
            }

            var vTime = oRow.CputmMkpf || oRow.CPUTM_MKPF || oRow.CputmMrkpf || oRow.CPUTM_MRKPF || "";
            var oTime = this._parseCputmDuration(vTime);

            // If time is missing, default to 00:00:00 (Midnight) of that day
            var h = oTime ? oTime.h : 0;
            var m = oTime ? oTime.min : 0;
            var s = oTime ? oTime.sec : 0;

            return new Date(
                dBudat.getFullYear(),
                dBudat.getMonth(),
                dBudat.getDate(),
                h, m, s, 0
            );
        },

        _isTodayDate: function (d) {
            if (!(d instanceof Date) || isNaN(d.getTime())) {
                return false;
            }
            var n = new Date();
            return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate();
        },

        _formatTodayYyyyMmDd: function () {
            var d = new Date();
            var y = d.getFullYear();
            var m = String(d.getMonth() + 1).padStart(2, "0");
            var day = String(d.getDate()).padStart(2, "0");
            return y + "-" + m + "-" + day;
        },

        _buildOrderSetFilters: function (sWerks) {
            var aFilters = [
                new Filter("Werks", FilterOperator.EQ, sWerks)
            ];
            var oBudat = this._sapBudatFromModel();
            if (oBudat) {
                aFilters.push(new Filter("Budat", FilterOperator.EQ, oBudat));
            }
            return aFilters;
        },

        onBudatChange: function () {
            var inputModel = this.getView().getModel("inputModel");
            inputModel.setProperty("/AUFNR", "");
            inputModel.setProperty("/CHARG", "");
            inputModel.setProperty("/MATNR", "");
            inputModel.setProperty("/MAKTX", "");
            inputModel.setProperty("/KAPTPROG", "");
            inputModel.setProperty("/orderMengeLimit", 0);
            inputModel.setProperty("/isBatchMaterialEnabled", false);
            this._setSuperAdminMode(false);
            this._orderSetCache = [];
            this._preloadOrderSetForPlant();
        },

        _preloadOrderSetForPlant: function () {
            var inputModel = this.getView().getModel("inputModel");
            var sWerks = inputModel.getProperty("/WERKS");
            var oBudat = this._sapBudatFromModel();
            if (!sWerks || !oBudat) {
                this._orderSetCache = [];
                return;
            }
            this._readEntitySet("/OrderSet", this._buildOrderSetFilters(sWerks)).then(function (aOrders) {
                this._orderSetCache = aOrders || [];
            }.bind(this)).catch(function () {
                this._orderSetCache = [];
            }.bind(this));
        },

        _fetchOrderByPlantAndBudat: function (sWerks) {
            var oBudat = this._sapBudatFromModel();
            console.log("OrderSet GET_ENTITYSET call with filters:", sWerks, oBudat);

            if (!oBudat) {
                return Promise.resolve(null);
            }

            var aFilters = this._buildOrderSetFilters(sWerks);

            return this._readEntitySet("/OrderSet", aFilters).then(function (aResults) {
                return aResults && aResults.length > 0 ? aResults[0] : null;
            });
        },

        _fetchOrderByMaterialPlantBatch: function (sMatnr, sWerks, sAufnr, sCharg) {
            var inputModel = this.getView().getModel("inputModel");
            if (!sCharg) {
                sCharg = inputModel ? inputModel.getProperty("/CHARG") : "";
            }
            // Shift selected in the header. OrderSet has one entry per shift for the same
            // order/batch (e.g. SF-A Menge 1063, SF-B Menge 4128), so without matching the
            // shift .find() returned the first (A shift) entry and overwrote the B shift
            // quantity/shift duration after the table loaded.
            var sKaptprog = String((inputModel && inputModel.getProperty("/KAPTPROG")) || "").trim();
            var fnFindOrder = function (aOrders) {
                return (aOrders || []).find(function (oOrder) {
                    var bAufnr = !sAufnr || String(oOrder.Aufnr || oOrder.AUFNR || "") === String(sAufnr);
                    var bMatnr = !sMatnr || String(oOrder.Matnr || oOrder.MATNR || "") === String(sMatnr);
                    var sOrderCharg = String(oOrder.Charg || oOrder.CHARG || oOrder.Charrg || oOrder.CHARRG || "");
                    var bCharg = !sCharg || !sOrderCharg || sOrderCharg === String(sCharg);
                    var sOrderShift = String(oOrder.Kaptprog || oOrder.KAPTPROG || "").trim();
                    var bShift = !sKaptprog || !sOrderShift || sOrderShift === sKaptprog;
                    return bAufnr && bMatnr && bCharg && bShift;
                }) || null;
            };

            var oCached = fnFindOrder(this._orderSetCache || []);
            if (oCached) {
                this._setSuperAdminMode(this._isSuperAdminFlag(this._getBackendZflag(oCached)));
                return Promise.resolve(oCached);
            }

            if (!sWerks || !this._sapBudatFromModel()) {
                return Promise.resolve(null);
            }

            return this._readEntitySet("/OrderSet", this._buildOrderSetFilters(sWerks)).then(function (aOrders) {
                this._orderSetCache = aOrders || [];
                var oOrder = fnFindOrder(this._orderSetCache);
                if (oOrder) {
                    this._setSuperAdminMode(this._isSuperAdminFlag(this._getBackendZflag(oOrder)));
                }
                return oOrder;
            }.bind(this));
        },

        /**
         * Fetch Resources
         */
        _fetchResources: function () {
            console.log("API Call: _fetchResources triggered");
            var sPlant = this.getView().getModel("inputModel").getProperty("/WERKS");
            if (sPlant) {
                // This triggers the Backend Debugger
                this._readEntitySet("/ResourceSet", [
                    new Filter("Werks", FilterOperator.EQ, sPlant)
                ]).catch(function () { });
            }
        },

        /**
         * ==============================
         * SHARED CHANGE LOGIC (Desktop + Mobile)
         * ==============================
         */
        _performChangeAction: function (oRow, iRowIndex) {
            console.log("Change Action Triggered for row:", oRow);

            if (this._isRowExpired(oRow)) {
                oRow.timeWindowExpired = true;
                oRow.editable = false;
                return { success: false, message: "Time exceeds 4 hours. Please contact admin." };
            }

            // Allow Edit
            oRow.timeWindowExpired = false;
            oRow.editable = true;
            return { success: true, message: "Edit Mode Enabled" };
        },

        /**
         * Change selected row (Desktop).
         * Only allowed if the row was created TODAY and within the 4-hour window.
         */
        onChangeRow: function () {
            var tableModel = this.getView().getModel("tableModel");
            var selectedIndex = this._getSelectedRowIndex();

            if (selectedIndex === -1) {
                MessageBox.warning(this.getText("selectRowEdit"));
                return;
            }

            var aRows = tableModel.getProperty("/rows") || [];
            var result = this._performChangeAction(aRows[selectedIndex], selectedIndex);

            tableModel.setProperty("/rows", aRows);
            tableModel.refresh(true);

            if (result.success) {
                MessageToast.show(result.message);
            } else {
                MessageBox.error(result.message);
            }
        },

        /**
         * Delete selected row
         */
        _buildOrderHeaderDeleteKeys: function (oRow) {
            var inputModel = this.getView().getModel("inputModel");
            var sCharg = inputModel ? inputModel.getProperty("/CHARG") : "";
            if (!sCharg && oRow) {
                sCharg = oRow.CHARG || oRow.Charg || oRow.CHARRG || oRow.Charrg || "";
            }
            var sKaptprog = inputModel ? inputModel.getProperty("/KAPTPROG") : "";
            if (!sKaptprog && oRow) {
                sKaptprog = oRow.Kaptprog || oRow.KAPTPROG || oRow.ZSHIFT || oRow.Zshift || oRow.Shift || "";
            }
            return {
                Matnr: inputModel.getProperty("/MATNR") || "",
                Werks: inputModel.getProperty("/WERKS") || "",
                Arbpl: (oRow && (oRow.ARBPL || oRow.ARBPL_DESC)) || "",
                Aufnr: inputModel.getProperty("/AUFNR") || "",
                Charg: sCharg || "",
                Budat: this._sapBudatFromModel(),
                Zskugrcodecrs: (oRow && oRow.ZSKUGRCODECRS) || "",
                Kaptprog: sKaptprog || ""
            };
        },

        _readODataErrorMessage: function (oError, sFallback) {
            var sMsg = sFallback || "Request failed.";
            try {
                var oResponse = JSON.parse(oError.responseText);
                if (oResponse && oResponse.error && oResponse.error.message && oResponse.error.message.value) {
                    sMsg = oResponse.error.message.value;
                }
            } catch (e) { }
            return sMsg;
        },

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
                        var rows = tableModel.getProperty("/rows") || [];
                        var oRow = rows[selectedIndex];
                        var oModel = that._getODataModel();
                        var mKeys = that._buildOrderHeaderDeleteKeys(oRow);
                        var sPath = "/" + oModel.createKey("OrderheaderSet", mKeys);

                        sap.ui.core.BusyIndicator.show(0);
                        oModel.remove(sPath, {
                            success: function () {
                                sap.ui.core.BusyIndicator.hide();
                                rows.splice(selectedIndex, 1);
                                rows = that._renumberRows(rows);
                                tableModel.setProperty("/rows", rows);
                                tableModel.setProperty("/hasRows", (rows && rows.length) ? true : false);
                                tableModel.setProperty("/hasSelection", false);
                                tableModel.setProperty("/selectedRowIndex", -1);
                                that._updateRemainingQuantity();
                                that._calculateOverallOEE();
                                tableModel.refresh(true);

                                // Clear cache to force refresh on next F4 search
                                that._orderSetCache = [];

                                var oTable = that.getView().byId("downtimeTable");
                                if (oTable) {
                                    oTable.clearSelection();
                                }

                                MessageToast.show(that.getText("rowDeletedSuccess"));
                            },
                            error: function (oError) {
                                sap.ui.core.BusyIndicator.hide();
                                MessageBox.error(that._readODataErrorMessage(oError, that.getText("deleteBackendFailed")));
                            }
                        });
                    }
                }
            });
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

        /**
         * Value help handlers
         */
        onMaterialValueHelp: function (oEvent) {
            this._openMaterialValueHelp(oEvent.getSource());
        },

        onPlantValueHelp: function (oEvent) {
            this._openPlantValueHelp(oEvent.getSource());
        },

        onBatchValueHelp: function (oEvent) {
            this._openBatchValueHelp(oEvent.getSource());
        },

        onProcessOrderValueHelp: function (oEvent) {
            this._openProcessOrderValueHelp(oEvent.getSource());
        },

        _applySuggestionsToInput: function (oInput, aItems, fnText) {
            oInput.destroySuggestionItems();
            (aItems || []).forEach(function (oRow) {
                oInput.addSuggestionItem(new Item({
                    key: fnText(oRow),
                    text: fnText(oRow)
                }));
            });
        },

        onPlantSuggest: function (oEvent) {
            var that = this;
            var sTerm = (oEvent.getParameter("suggestValue") || "").toLowerCase();
            var oInput = oEvent.getSource();
            try {
                console.log("onPlantSuggest fired", sTerm, "inputId:", oInput.getId());
            } catch (e) { }

            var apply = function (aPlants) {
                var aFiltered = (aPlants || []).filter(function (oPlant) {
                    var sWerks = String(oPlant.Werks || "").toLowerCase();
                    var sName = String(oPlant.Name1 || "").toLowerCase();
                    return !sTerm || sWerks.indexOf(sTerm) > -1 || sName.indexOf(sTerm) > -1;
                }).slice(0, 50);
                that._applySuggestionsToInput(oInput, aFiltered, function (oPlant) {
                    return (oPlant.Werks || "");
                });
            };

            if (this._vhData && Array.isArray(this._vhData.plants) && this._vhData.plants.length) {
                apply(this._vhData.plants);
                return;
            }

            this._readEntitySet("/PlantSet").then(function (aPlants) {
                that._vhData = that._vhData || {};
                that._vhData.plants = aPlants || [];
                apply(aPlants || []);
            }).catch(function () {
                that._applySuggestionsToInput(oInput, [], function () { return ""; });
            });
        },

        onProcessOrderSuggest: function (oEvent) {
            var that = this;
            var sTerm = (oEvent.getParameter("suggestValue") || "").toLowerCase();
            var oInput = oEvent.getSource();
            try {
                console.log("onProcessOrderSuggest fired", sTerm, "inputId:", oInput.getId());
            } catch (e) { }
            var inputModel = this.getView().getModel("inputModel");
            var sWerks = inputModel.getProperty("/WERKS");

            if (!sWerks || !this._sapBudatFromModel()) {
                this._applySuggestionsToInput(oInput, [], function () { return ""; });
                return;
            }

            var apply = function (aOrders) {
                var aFiltered = (aOrders || []).filter(function (oOrder) {
                    var sAufnr = String(oOrder.Aufnr || oOrder.AUFNR || "").toLowerCase();
                    var sMatnr = String(oOrder.Matnr || oOrder.MATNR || "").toLowerCase();
                    var sMaktx = String(oOrder.Maktx || oOrder.MAKTX || "").toLowerCase();
                    var sCharg = String(oOrder.Charg || oOrder.CHARG || oOrder.Charrg || oOrder.CHARRG || "").toLowerCase();
                    return !sTerm || sAufnr.indexOf(sTerm) > -1 || sMatnr.indexOf(sTerm) > -1 || sMaktx.indexOf(sTerm) > -1 || sCharg.indexOf(sTerm) > -1;
                }).slice(0, 50);
                that._applySuggestionsToInput(oInput, aFiltered, function (oOrder) {
                    return oOrder.Aufnr || oOrder.AUFNR || "";
                });
            };

            var pOrders = (this._orderSetCache && this._orderSetCache.length)
                ? Promise.resolve(this._orderSetCache)
                : this._readEntitySet("/OrderSet", this._buildOrderSetFilters(sWerks));

            pOrders.then(function (aOrders) {
                that._orderSetCache = aOrders || [];
                apply(aOrders || []);
            }).catch(function () {
                that._applySuggestionsToInput(oInput, [], function () { return ""; });
            });
        },

        onProcessOrderSuggestionSelected: function (oEvent) {
            var oItem = oEvent.getParameter("selectedItem");
            var sAufnr = oItem && (oItem.getKey ? oItem.getKey() : oItem.getText && oItem.getText());
            var inputModel = this.getView().getModel("inputModel");
            var sCharg = inputModel ? inputModel.getProperty("/CHARG") : "";
            var aOrders = this._orderSetCache || [];
            var oSelected = aOrders.find(function (oOrder) {
                var bAufnr = String(oOrder.Aufnr || oOrder.AUFNR || "") === String(sAufnr || "");
                var sOrderCharg = String(oOrder.Charg || oOrder.CHARG || oOrder.Charrg || oOrder.CHARRG || "");
                var bCharg = !sCharg || !sOrderCharg || sOrderCharg === String(sCharg);
                return bAufnr && bCharg;
            });

            if (!oSelected) {
                this._setSuperAdminMode(false);
                return;
            }

            this._applySelectedProcessOrder(oSelected);
        },

        onProcessOrderChange: function (oEvent) {
            var sAufnr = oEvent.getParameter("value") || "";
            var inputModel = this.getView().getModel("inputModel");
            inputModel.setProperty("/AUFNR", sAufnr);

            if (!sAufnr) {
                this._setSuperAdminMode(false);
                return;
            }

            var fnApplyIfFound = function (aOrders) {
                var sCharg = inputModel ? inputModel.getProperty("/CHARG") : "";
                var oSelected = (aOrders || []).find(function (oOrder) {
                    var bAufnr = String(oOrder.Aufnr || oOrder.AUFNR || "") === String(sAufnr);
                    var sOrderCharg = String(oOrder.Charg || oOrder.CHARG || oOrder.Charrg || oOrder.CHARRG || "");
                    var bCharg = !sCharg || !sOrderCharg || sOrderCharg === String(sCharg);
                    return bAufnr && bCharg;
                });
                if (oSelected) {
                    this._applySelectedProcessOrder(oSelected);
                    return true;
                }
                this._setSuperAdminMode(false);
                return false;
            }.bind(this);

            if (fnApplyIfFound(this._orderSetCache || [])) {
                return;
            }

            var sWerks = inputModel.getProperty("/WERKS");
            if (!sWerks || !this._sapBudatFromModel()) {
                return;
            }

            this._readEntitySet("/OrderSet", this._buildOrderSetFilters(sWerks)).then(function (aOrders) {
                this._orderSetCache = aOrders || [];
                fnApplyIfFound(this._orderSetCache);
            }.bind(this)).catch(function () {
                this._setSuperAdminMode(false);
            }.bind(this));
        },

        _applySelectedProcessOrder: function (oSelected) {
            var inputModel = this.getView().getModel("inputModel");
            var sAufnr = oSelected.Aufnr || oSelected.AUFNR || "";
            var sCharg = oSelected.Charg || oSelected.CHARG || oSelected.Charrg || oSelected.CHARRG || "";
            var sMatnr = oSelected.Matnr || oSelected.MATNR || "";
            var sMaktx = oSelected.Maktx || oSelected.MAKTX || "";
            var sWerks = inputModel.getProperty("/WERKS") || oSelected.Werks || oSelected.WERKS || "";

            // Call PrioritySet with the resolved Werks (never blank if oSelected has it)
            if (sWerks) {
                this._callPrioritySet(sWerks);
            }

            var sKaptprog = oSelected.Kaptprog || oSelected.KAPTPROG || "";
            inputModel.setProperty("/AUFNR", sAufnr);
            inputModel.setProperty("/CHARG", sCharg);
            inputModel.setProperty("/MATNR", sMatnr);
            inputModel.setProperty("/MAKTX", sMaktx);
            inputModel.setProperty("/KAPTPROG", sKaptprog);
            if (sWerks && !inputModel.getProperty("/WERKS")) {
                inputModel.setProperty("/WERKS", sWerks);
            }
            inputModel.setProperty("/isBatchMaterialEnabled", true);
            inputModel.setProperty("/orderMengeLimit", this._toNumberSafe(oSelected.Menge || oSelected.MENGE || 0));
            inputModel.setProperty("/shiftDuration", this._toNumberSafe(oSelected.ShiftDuration || oSelected.Shiftduration || oSelected.ShiftTime || oSelected.Shifttime || 0));
            this._setSuperAdminMode(this._isSuperAdminFlag(this._getBackendZflag(oSelected)));

            this._loadDisplayDataForCurrentInput(false);
        },

        /**
         * Load PrioritySet values for selected plant and cache them for value help.
         */
        _callPrioritySet: function (sWerks) {
            if (!sWerks) {
                this._prioritySetCache = [];
                this.getView().getModel("dropdownModel").setProperty("/priorityOptions", []);
                this._refreshRowPriorityOptions();
                return;
            }
            return this._readEntitySet("/PrioritySet", [
                new Filter("Werks", FilterOperator.EQ, sWerks)
            ], { "$top": "9999" }).then(function (aResults) {
                this._prioritySetCache = aResults || [];
                this.getView().getModel("dropdownModel").setProperty("/priorityOptions", this._prioritySetCache);
                this._refreshRowPriorityOptions();
                return this._prioritySetCache;
            }.bind(this)).catch(function (oError) {
                console.error("PrioritySet GET_ENTITYSET error:", oError);
                this._prioritySetCache = [];
                this.getView().getModel("dropdownModel").setProperty("/priorityOptions", []);
                this._refreshRowPriorityOptions();
                return [];
            }.bind(this));
        },

        /**
         * A line item's own Resource should not appear as a selectable option in
         * that same line item's "Priority In Other Line" dropdown (self-exclusion).
         */
        _refreshRowPriorityOptions: function () {
            var aFullList = this._prioritySetCache || [];
            var oTableModel = this.getView().getModel("tableModel");
            var aRows = (oTableModel && oTableModel.getProperty("/rows")) || [];

            aRows.forEach(function (oRow) {
                var sOwnArbpl = String((oRow && oRow.ARBPL) || "").trim().toUpperCase();
                oRow.PriorityOptions = aFullList.filter(function (oItem) {
                    var sKey = String((oItem && oItem.Arbpl) || "").trim().toUpperCase();
                    return sKey !== sOwnArbpl;
                });
            });

            if (oTableModel) {
                oTableModel.setProperty("/rows", aRows);
            }
        },

        onPriorityDropdownChange: function (oEvent) {
            var oSource = oEvent.getSource();
            var oContext = oSource.getBindingContext("tableModel");
            var sPath = oContext && oContext.getPath ? oContext.getPath() : (this._mobileActiveRowPath || "");
            if (!sPath) {
                return;
            }
            var sSelectedKey = oSource.getSelectedKey();
            var oItem = oSource.getSelectedItem();
            var oTableModel = this.getView().getModel("tableModel");

            oTableModel.setProperty(sPath + "/PRIORITY", String(sSelectedKey || ""));
            if (oItem && oItem.getBindingContext("tableModel")) {
                var oSelObj = oItem.getBindingContext("tableModel").getObject();
                oTableModel.setProperty(sPath + "/KTEXTUP", String((oSelObj && oSelObj.KtextUp) || ""));
            }

            this._recomputePlannedTotalAtPath(sPath);
            this._markRowEdited(sPath);
            oTableModel.refresh(true);
        },

        onPriorityValueHelp: function (oEvent) {
            var that = this;
            var oSource = oEvent.getSource();
            var oContext = oSource.getBindingContext("tableModel");
            if (!oContext) {
                return;
            }
            var sPath = oContext.getPath();
            var sWerks = this.getView().getModel("inputModel").getProperty("/WERKS");

            var fnOpen = function (aItems) {
                if (!aItems || !aItems.length) {
                    MessageBox.warning("No Priority Set data found.");
                    return;
                }
                that._openSimpleSelectDialog({
                    title: "Priority in Other Line",
                    items: aItems,
                    keyProp: "Arbpl",
                    descProp: "KtextUp",
                    onConfirm: function (oSelected) {
                        var tableModel = that.getView().getModel("tableModel");
                        tableModel.setProperty(sPath + "/PRIORITY", String(oSelected.Arbpl || ""));
                        tableModel.setProperty(sPath + "/KTEXTUP", String(oSelected.KtextUp || ""));
                        that._markRowEdited(sPath);
                        tableModel.refresh(true);
                    }
                });
            };

            if (Array.isArray(this._prioritySetCache) && this._prioritySetCache.length) {
                fnOpen(this._prioritySetCache);
                return;
            }

            if (!sWerks) {
                MessageBox.warning("Select Plant first.");
                return;
            }

            this._callPrioritySet(sWerks).then(function (aItems) {
                fnOpen(aItems || []);
            });
        },

        _openMaterialValueHelp: function (oInput) {
            var that = this;
            var inputModel = this.getView().getModel("inputModel");
            var sWerks = inputModel.getProperty("/WERKS");
            var sAufnr = inputModel.getProperty("/AUFNR");
            var sCharg = inputModel.getProperty("/CHARG");
            var oBudat = this._sapBudatFromModel();

            if (!oBudat || !sWerks || !sAufnr || !sCharg) {
                MessageBox.warning("Select Posting Date, Plant, Process Order, and Batch first");
                return;
            }

            console.log("MaterialSet GET_ENTITYSET call with filters:", oBudat, sWerks, sAufnr, sCharg);

            this._readEntitySet("/MaterialSet", [
                new Filter("Budat", FilterOperator.EQ, oBudat),
                new Filter("Werks", FilterOperator.EQ, sWerks),
                new Filter("Aufnr", FilterOperator.EQ, sAufnr),
                new Filter("Charg", FilterOperator.EQ, sCharg)
            ]).then(function (aMaterials) {
                that._openSimpleSelectDialog({
                    title: "Material Search",
                    items: aMaterials,
                    keyProp: "Matnr",
                    descProp: "Desp",
                    onConfirm: function (oSelected) {
                        var inputModel = that.getView().getModel("inputModel");
                        inputModel.setProperty("/MATNR", oSelected.Matnr || "");
                        inputModel.setProperty("/CRSSKU", oSelected.Crssku || "");
                        that.onMaterialPlantChange();
                    }
                });
            }).catch(function () {
                MessageBox.error("Failed to load MaterialSet");
            });
        },

        _openPlantValueHelp: function (oInput) {
            var that = this;
            console.log("PlantSet GET_ENTITYSET call");

            this._readEntitySet("/PlantSet").then(function (aPlants) {
                that._openSimpleSelectDialog({
                    title: "Plant Search",
                    items: aPlants,
                    keyProp: "Werks",
                    descProp: "Name1",
                    onConfirm: function (oSelected) {
                        var inputModel = that.getView().getModel("inputModel");
                        inputModel.setProperty("/WERKS", oSelected.Werks || "");
                        that.onMaterialPlantChange();
                    }
                });
            }).catch(function () {
                MessageBox.error("Failed to load PlantSet");
            });
        },

        /**
         * Resource field (Table) Value Help
         */
        onResourceValueHelp: function (oEvent) {
            var that = this;
            var oSource = oEvent.getSource();
            var oContext = oSource.getBindingContext("tableModel");
            var sPath = oContext.getPath();

            // Use cached backend results
            var aCachedResults = this._rowSetCache || [];

            if (aCachedResults.length === 0) {
                MessageBox.warning(
                    "Please click 'Add Row' first to fetch machine data."
                );
                return;
            }

            this._openSimpleSelectDialog({
                title: "Select Resource",
                items: aCachedResults,
                keyProp: "Arbpl",
                descProp: "",

                onConfirm: function (oBackendRow) {
                    var tableModel = that.getView().getModel("tableModel");

                    // ==============================
                    // BASIC DATA
                    // ==============================
                    tableModel.setProperty(
                        sPath + "/ARBPL",
                        oBackendRow.Arbpl || oBackendRow.ARBPL || ""
                    );

                    tableModel.setProperty(
                        sPath + "/ARBPL_DESC",
                        that._resourceDescFromObj(oBackendRow)
                    );

                    tableModel.setProperty(
                        sPath + "/ZSKUGRCODECRS",
                        oBackendRow.Zskugrdecrs ||
                        oBackendRow.Zskugrcodecrs ||
                        ""
                    );

                    // ==============================
                    // NUMERIC DATA
                    // ==============================
                    tableModel.setProperty(
                        sPath + "/MENGE",
                        String(parseFloat(oBackendRow.Menge || 0))
                    );

                    // Was missing here — every OEE/priority/shift-time check downstream
                    // reads this per row, so a new row always had ShiftTime=0 until now.
                    tableModel.setProperty(
                        sPath + "/ShiftTime",
                        oBackendRow.ShiftTime || oBackendRow.Shifttime || oBackendRow.SHIFTTIME || ""
                    );

                    tableModel.setProperty(
                        sPath + "/ZEQP_NO_DT",
                        String(parseFloat(oBackendRow.ZeqpNoDt || 0))
                    );

                    tableModel.setProperty(
                        sPath + "/ZTOT_DT",
                        String(parseFloat(oBackendRow.ZtotDt || 0))
                    );

                    tableModel.setProperty(
                        sPath + "/ZTOT_PLANNED_DT",
                        String(parseFloat(oBackendRow.ZplTdt || 0))
                    );

                    // Break Time is now user-entered and starts blank on a new row; the
                    // group total already booked in the DB is kept separately in
                    // ZBREAK_BOOKED for the cumulative limit check (see _validateBreakTime).
                    tableModel.setProperty(
                        sPath + "/ZBREAK_TIME",
                        ""
                    );

                    tableModel.setProperty(
                        sPath + "/ZBREAK_BOOKED",
                        parseFloat(oBackendRow.ZbreakTime || 0)
                    );

                    tableModel.setProperty(
                        sPath + "/ZPL_DT",
                        String(parseFloat(oBackendRow.ZplDt || 0))
                    );

                    tableModel.setProperty(
                        sPath + "/PRIORITY",
                        String(parseFloat(oBackendRow.ZpriorityOl || 0))
                    );

                    tableModel.setProperty(
                        sPath + "/ZpriorityOlUom",
                        String(parseFloat(oBackendRow.ZpriorityOlUom || 0))
                    );

                    tableModel.setProperty(
                        sPath + "/ZEQP_BREAK_TOTAL",
                        String(parseFloat(oBackendRow.ZeqpBt || 0))
                    );

                    tableModel.setProperty(
                        sPath + "/ZUTILITY_FAIL_DT",
                        String(parseFloat(oBackendRow.ZeqpFailure || 0))
                    );

                    tableModel.setProperty(
                        sPath + "/ZCUT_BLADE_DT",
                        String(parseFloat(oBackendRow.ZcuttingBlCh || 0))
                    );

                    tableModel.setProperty(
                        sPath + "/ZCHANGEOVER_DT",
                        String(parseFloat(oBackendRow.Zchangeovr || 0))
                    );

                    tableModel.setProperty(
                        sPath + "/ZFILL_BULK_DT",
                        String(parseFloat(oBackendRow.ZfillBulk || 0))
                    );

                    tableModel.setProperty(
                        sPath + "/ZPM_STOCK_DT",
                        String(parseFloat(oBackendRow.ZpmStk || 0))
                    );

                    tableModel.setProperty(
                        sPath + "/ZSHIFT",
                        oBackendRow.Kaptprog || ""
                    );

                    tableModel.setProperty(
                        sPath + "/KTEXTUP",
                        oBackendRow.KtextUp || ""
                    );

                    // ==============================
                    // DATE + TIME + ADMIN DATA
                    // ==============================
                    var stamp = that._getRowSetStampFields(oBackendRow);

                    tableModel.setProperty(
                        sPath + "/CputmMkpf",
                        oBackendRow.CputmMkpf || ""
                    );

                    tableModel.setProperty(
                        sPath + "/Budat",
                        oBackendRow.Budat || ""
                    );

                    tableModel.setProperty(
                        sPath + "/MOSID",
                        stamp.mosid
                    );

                    tableModel.setProperty(
                        sPath + "/KAPID",
                        stamp.kapid
                    );

                    // IMPORTANT FOR 4 HOUR LOGIC
                    tableModel.setProperty(
                        sPath + "/Zflag",
                        oBackendRow.Zflag || oBackendRow.ZFLAG || ""
                    );

                    tableModel.setProperty(
                        sPath + "/ZTDEGSP",
                        String(parseFloat(oBackendRow.ZtdegSp || oBackendRow.Ztdegsp || oBackendRow.ZTDEGSP || 0))
                    );

                    var oUpdatedRow = tableModel.getProperty(sPath);
                    that._calculateOEE(oUpdatedRow);
                    that._calculateOverallOEE();

                    // ==============================
                    // DEBUGGING
                    // ==============================
                    console.log("Backend Row:", oBackendRow);
                    console.log("Stored Row Data:", {
                        Budat: oBackendRow.Budat,
                        CPUTM_MKPF: stamp.cputmMkpf,
                        Zflag: oBackendRow.Zflag || oBackendRow.ZFLAG || ""
                    });

                    // ==============================
                    // REFRESH
                    // ==============================
                    that._recomputePlannedTotalAtPath(sPath);
                    that._updateRemainingQuantity();
                    that._refreshRowPriorityOptions();
                    tableModel.refresh(true);

                    MessageToast.show(
                        "Machine selected: " + oBackendRow.Arbpl
                    );
                }
            });
        },

        _openBatchValueHelp: function (oInput) {
            var that = this;
            var inputModel = this.getView().getModel("inputModel");
            var sWerks = inputModel.getProperty("/WERKS");
            var sAufnr = inputModel.getProperty("/AUFNR");
            var oBudat = this._sapBudatFromModel();

            if (!oBudat || !sWerks || !sAufnr) {
                MessageBox.warning("Select Posting Date, Plant, and Process Order first");
                return;
            }

            console.log("BatchSet filters:", oBudat, sWerks, sAufnr);

            this._readEntitySet("/BatchSet", [
                new Filter("Budat", FilterOperator.EQ, oBudat),
                new Filter("Werks", FilterOperator.EQ, sWerks),
                new Filter("Aufnr", FilterOperator.EQ, sAufnr)
            ]).then(function (aBatches) {
                that._openSimpleSelectDialog({
                    title: "Batch Search",
                    items: aBatches,
                    keyProp: "Charg",
                    descProp: "",
                    onConfirm: function (oSelected) {
                        var sCharg = oSelected.Charg || "";
                        inputModel.setProperty("/CHARG", sCharg);
                        that.onBatchChange({ getParameter: function () { return sCharg; } });
                    }
                });
            }).catch(function () {
                MessageBox.error("Failed to load BatchSet");
            });
        },

        _openProcessOrderValueHelp: function (oInput) {
            var that = this;
            var inputModel = this.getView().getModel("inputModel");
            var sWerks = inputModel.getProperty("/WERKS");

            if (!sWerks) {
                MessageBox.warning("Select Plant first");
                return;
            }

            if (!this._sapBudatFromModel()) {
                MessageBox.warning(this.getText("selectPostingDateFirst"));
                return;
            }

            console.log("OrderSet Value Help GET_ENTITYSET call with filters:", sWerks, this._sapBudatFromModel());

            var pOrders = (this._orderSetCache && this._orderSetCache.length)
                ? Promise.resolve(this._orderSetCache)
                : this._readEntitySet("/OrderSet", this._buildOrderSetFilters(sWerks));

            pOrders.then(function (aOrders) {
                var aItems = (aOrders || []).map(function (oOrder) {
                    var sMatnr = oOrder.Matnr || oOrder.MATNR || "";
                    var sMaktx = oOrder.Maktx || oOrder.MAKTX || "";
                    var sCharg = oOrder.Charg || oOrder.CHARG || oOrder.Charrg || oOrder.CHARRG || "";
                    var sAufnr = oOrder.Aufnr || oOrder.AUFNR || "";
                    var sKaptprog = oOrder.Kaptprog || oOrder.KAPTPROG || "";
                    oOrder._AufnrDisplay = sAufnr + (sCharg ? " | Batch: " + sCharg : "") + (sKaptprog ? " | " + sKaptprog : "");
                    oOrder._OrderSetDisplay = [
                        sMatnr,
                        sMaktx
                    ].filter(Boolean).join(" | ");

                    var bIsDone = (oOrder.Zsign === "X" || oOrder.ZSIGN === "X");
                    oOrder._InfoText = bIsDone ? "Done" : "";
                    oOrder._InfoState = bIsDone ? "Success" : "None";
                    oOrder._HighlightState = bIsDone ? "Success" : "None";

                    return oOrder;
                });

                that._openSimpleSelectDialog({
                    title: "Process Order Search",
                    items: aItems,
                    keyProp: "_AufnrDisplay",
                    descProp: "_OrderSetDisplay",
                    infoProp: "_InfoText",
                    infoStateProp: "_InfoState",
                    highlightProp: "_HighlightState",
                    onConfirm: function (oSelected) {
                        that._applySelectedProcessOrder(oSelected);
                    }
                });
            }).catch(function () {
                MessageBox.error("Failed to load OrderSet");
            });
        },

        _openSimpleSelectDialog: function (mConfig) {
            var oDialog = new SelectDialog({
                title: mConfig.title,
                rememberSelections: false,
                contentHeight: "70%",
                items: {
                    path: "vh>/items",
                    template: new StandardListItem({
                        title: "{vh>" + mConfig.keyProp + "}",
                        description: mConfig.descProp ? "{vh>" + mConfig.descProp + "}" : "",
                        info: mConfig.infoProp ? "{vh>" + mConfig.infoProp + "}" : "",
                        infoState: mConfig.infoStateProp ? "{vh>" + mConfig.infoStateProp + "}" : "None",
                        highlight: mConfig.highlightProp ? "{vh>" + mConfig.highlightProp + "}" : "None"
                    })
                },
                search: function (oEvent) {
                    var sValue = oEvent.getParameter("value");
                    var aFilters = [];

                    if (sValue) {
                        aFilters.push(new Filter({
                            filters: [
                                new Filter(mConfig.keyProp, FilterOperator.Contains, sValue),
                                mConfig.descProp ? new Filter(mConfig.descProp, FilterOperator.Contains, sValue) : null
                            ].filter(Boolean),
                            and: false
                        }));
                    }

                    oEvent.getSource().getBinding("items").filter(aFilters);
                },
                confirm: function (oEvent) {
                    var oItem = oEvent.getParameter("selectedItem");
                    var oCtx = oItem && oItem.getBindingContext("vh");
                    var oObj = oCtx && oCtx.getObject();

                    if (oObj && mConfig.onConfirm) {
                        mConfig.onConfirm(oObj);
                    }
                }
            });

            var oVhModel = new JSONModel({ items: mConfig.items || [] });
            oVhModel.setSizeLimit(10000);
            oDialog.setModel(oVhModel, "vh");
            this.getView().addDependent(oDialog);
            // Attach suggest behavior to the dialog's internal search field so
            // typing inside the value-help shows typeahead suggestions.
            try {
                var oSearchField = oDialog.getAggregation("_searchField") || oDialog.getAggregation("searchField");
                if (oSearchField && oSearchField.attachSuggest) {
                    // Disable built-in filtering of suggestion list — we'll control suggestions
                    if (oSearchField.setFilterSuggests) {
                        oSearchField.setFilterSuggests(false);
                    }

                    oSearchField.attachSuggest(function (oEvent) {
                        var sTerm = (oEvent.getParameter("suggestValue") || "").toLowerCase();
                        var aItems = mConfig.items || [];
                        var aFiltered = (aItems || []).filter(function (oItem) {
                            var sKey = String(oItem[mConfig.keyProp] || "").toLowerCase();
                            var sDesc = String(mConfig.descProp ? oItem[mConfig.descProp] : "" || "").toLowerCase();
                            return !sTerm || sKey.indexOf(sTerm) > -1 || sDesc.indexOf(sTerm) > -1;
                        }).slice(0, 50);

                        try { oSearchField.destroySuggestionItems(); } catch (e) { }
                        aFiltered.forEach(function (oItem) {
                            var sText = String(oItem[mConfig.keyProp] || "");
                            var sKey = sText;
                            try {
                                oSearchField.addSuggestionItem(new Item({ key: sKey, text: sText }));
                            } catch (e) { }
                        });
                    });
                }
            } catch (e) { /* non-fatal: continue to open dialog */ }

            oDialog.open();
        },

        /**
         * Table input field handlers
         */
        /**
         * Max Priority in Minutes allowed for a row = remaining ShiftTime.
         * Break Time is no longer nested into this limit: it is its own separate
         * deduction in the Operating Time formula (see _calculateOEE).
         * Returns null when ShiftTime is not loaded (check is skipped).
         */
        _getPriorityLimit: function (oRow) {
            var vShiftTime = oRow.ShiftTime || oRow.Shifttime || oRow.SHIFTTIME;

            // Not loaded (empty) -> skip. "0000" means no time left and is still checked.
            if (vShiftTime === undefined || vShiftTime === null || String(vShiftTime).trim() === "") {
                return null;
            }
            return this._toNumberSafe(vShiftTime);
        },

        /**
         * Priority in Minutes validation. Returns an error message, or null if OK.
         * Skipped when Quantity or Priority is not entered.
         * nPriorityOverride: value being typed (live change), optional.
         */
        _checkPriority: function (oRow, nPriorityOverride) {
            if (!oRow) {
                return null;
            }
            var nQty = this._toNumberSafe(oRow.MENGE);
            var nPriority = (nPriorityOverride !== undefined) ? nPriorityOverride : this._toNumberSafe(oRow.ZpriorityOlUom);
            if (!(nQty > 0) || !(nPriority > 0)) {
                return null;
            }
            var nMax = this._getPriorityLimit(oRow);
            if (nMax === null || nPriority < nMax) {
                return null;
            }
            return "Priority in Minutes (" + nPriority + ") cannot be equal to or exceed available shift time (" +
                nMax + " min) for " + (oRow.ARBPL || "this line") + ".";
        },

        _validateRowTimes: function (oRow) {
            if (!oRow) {
                return { valid: true };
            }

            var nQty = this._getEffectiveQty(oRow);
            var nSpeed = parseFloat(oRow.ZtdegSp || oRow.Ztdegsp || oRow.ZTDEGSP) || 0;
            var nShutdown = parseFloat(oRow.ZTOT_DT) || 0;

            // Shift limit parsed from RowSet/MultilevelSet
            var nShiftLimit = parseFloat(oRow.ShiftTime || oRow.Shifttime || oRow.SHIFTTIME) || 0;

            // Priority in Minutes check (shared rule, see _checkPriority): skipped when
            // Quantity or Priority is not entered; break deducted only on a full shift.
            var sPriorityError = this._checkPriority(oRow);
            if (sPriorityError) {
                return { valid: false, message: sPriorityError };
            }

            // ShiftTime not loaded (empty): don't compare shift limits against 0.
            // A real "0000" from the backend (no time left) is still validated below.
            var vShiftRaw = oRow.ShiftTime || oRow.Shifttime || oRow.SHIFTTIME;
            if (vShiftRaw === undefined || vShiftRaw === null || String(vShiftRaw).trim() === "") {
                return { valid: true };
            }

            if (nSpeed > 0) {
                var nValue = nQty / nSpeed;
                if (nValue > nShiftLimit) {
                    return {
                        valid: false,
                        message: "Emami Message !! Production is not allowed since actual hrs exceeding Shift allotted hrs "
                    };
                }

                var nTotalTime = nValue + nShutdown;
                if (nTotalTime > nShiftLimit) {
                    return {
                        valid: false,
                        message: "Total shift time of " + nTotalTime.toFixed(1) + " minutes (Production: " + nValue.toFixed(1) + " mins + Shutdown: " + nShutdown.toFixed(1) + " mins) exceeds the shift limit of " + nShiftLimit + " minutes."
                    };
                }
            }

            if (nShutdown > nShiftLimit) {
                return {
                    valid: false,
                    message: "Total Shutdown Time of " + nShutdown + " minutes exceeds the shift limit of " + nShiftLimit + " minutes."
                };
            }

            return { valid: true };
        },

        _calculateOEE: function (oRow) {
            if (!oRow) return;

            var nQty = this._getEffectiveQty(oRow);
            var nSpeed = this._toNumberSafe(oRow.ZTDEGSP || oRow.ZtdegSp || oRow.Ztdegsp);
            var nShutdown = this._toNumberSafe(oRow.ZTOT_DT);
            var nBreak = this._toNumberSafe(oRow.ZBREAK_TIME);
            var nShiftTime = this._toNumberSafe(oRow.ShiftTime);
            var nPriority = this._toNumberSafe(oRow.ZpriorityOlUom);

            if ((nShiftTime - nBreak) < nPriority) {
                // Validation handled at input level in onOEEDependentLiveChange
            }


            if (nSpeed > 0 && nQty > 0) {
                var nLoadtime = nShiftTime - nPriority;
                var nOperatingTime = nLoadtime - nShutdown - nBreak;

                var nAvailability = 0;
                if (nLoadtime > 0) {
                    nAvailability = (nOperatingTime / nLoadtime) * 100;
                }

                var nTotalQty = nSpeed * nOperatingTime;

                var nPerformance = 0;
                if (nTotalQty > 0) {
                    nPerformance = (nQty / nTotalQty) * 100; // Performance as percentage
                }

                var nOEE = (nAvailability * nPerformance) / 100;
                oRow.Oee = nOEE.toFixed(2);
            } else {
                oRow.Oee = "0.00";
            }
        },

        /**
         * Overall OEE across all filled line items (desktop summary).
         * Sums Loadtime/OperatingTime/Qty across rows (same guard as _calculateOEE:
         * only rows with speed > 0 and qty > 0 contribute) rather than averaging
         * per-row percentages, so it stays a correctly time-weighted figure.
         */
        _calculateOverallOEE: function () {
            var tableModel = this.getView().getModel("tableModel");
            if (!tableModel) return;

            var aRows = tableModel.getProperty("/rows") || [];
            var nLoadtimeSum = 0;
            var nOperatingTimeSum = 0;
            var nQtySum = 0;
            var nTheoreticalQtySum = 0;

            aRows.forEach(function (oRow) {
                var nQty = this._getEffectiveQty(oRow);
                var nSpeed = this._toNumberSafe(oRow.ZTDEGSP || oRow.ZtdegSp || oRow.Ztdegsp);
                var nShutdown = this._toNumberSafe(oRow.ZTOT_DT);
                var nBreak = this._toNumberSafe(oRow.ZBREAK_TIME);
                var nShiftTime = this._toNumberSafe(oRow.ShiftTime);
                var nPriority = this._toNumberSafe(oRow.ZpriorityOlUom);

                if (nSpeed > 0 && nQty > 0) {
                    var nLoadtime = nShiftTime - nPriority;
                    var nOperatingTime = nLoadtime - nShutdown - nBreak;

                    nLoadtimeSum += nLoadtime;
                    nOperatingTimeSum += nOperatingTime;
                    nQtySum += nQty;
                    nTheoreticalQtySum += nSpeed * nOperatingTime;
                }
            }, this);

            var nAvailability = nLoadtimeSum > 0 ? (nOperatingTimeSum / nLoadtimeSum) * 100 : 0;
            var nPerformance = nTheoreticalQtySum > 0 ? (nQtySum / nTheoreticalQtySum) * 100 : 0;
            var nOverallOEE = (nAvailability * nPerformance) / 100;

            tableModel.setProperty("/overallOee", nOverallOEE.toFixed(2));
        },

        onOEEDependentLiveChange: function (oEvent) {
            var oSource = oEvent.getSource();
            var oContext = oSource.getBindingContext("tableModel");
            if (!oContext) {
                return;
            }

            var oModel = oContext.getModel();
            var sPath = oContext.getPath();
            var oRow = oContext.getObject() || {};
            var sNewValue = oEvent.getParameter("value");
            var oValueBinding = oSource.getBinding("value");
            var sFieldPath = oValueBinding && oValueBinding.getPath ? oValueBinding.getPath() : "";

            if (sFieldPath) {
                oRow[sFieldPath] = sNewValue;
            }

            // Real-time inline validation for Priority in Minutes field
            if (sFieldPath === "ZpriorityOlUom") {
                var nPriority = parseFloat(sNewValue) || 0;
                var sPriorityError = this._checkPriority(oRow, nPriority);

                //Check New Changes for Priority in Minutes field validation

                // if (nPriority > nMaxAllowed) {
                //     if (oSource.setValueState) {
                //         oSource.setValueState(ValueState.Error);
                //         oSource.setValueStateText(
                //             "Priority in Minutes (" + nPriority + ") cannot exceed Shift Time minus Length Of Break (" + nMaxAllowed + ")."
                //         );
                //     }
                // } else {
                //     if (oSource.setValueState) {
                //         oSource.setValueState(ValueState.None);
                //         oSource.setValueStateText("");
                //     }
                // }


                if (sPriorityError) {
                    if (oSource.setValueState) {
                        oSource.setValueState(ValueState.Error);
                        oSource.setValueStateText(sPriorityError);
                    }
                } else {
                    if (oSource.setValueState) {
                        oSource.setValueState(ValueState.None);
                        oSource.setValueStateText("");
                    }
                }

                //End Changes



            }

            this._calculateOEE(oRow);
            oModel.setProperty(sPath + "/Oee", oRow.Oee);
            this._calculateOverallOEE();
        },

        onShutdownComponentChange: function (oEvent) {
            var oSource = oEvent.getSource();
            var oContext = oSource.getBindingContext("tableModel");
            if (!oContext) {
                return;
            }

            this._markRowEdited(oContext.getPath());

            var oRow = oContext.getObject() || {};
            var oValidation = this._validateRowTimes(oRow);
            if (!oValidation.valid) {
                if (oSource && oSource.setValueState) {
                    oSource.setValueState(ValueState.Error);
                    oSource.setValueStateText(oValidation.message);
                }
                MessageBox.error(oValidation.message);
            } else {
                if (oSource && oSource.setValueState) {
                    oSource.setValueState(ValueState.None);
                    oSource.setValueStateText("");
                }
            }
        },

        onPriorityMinutesChange: function (oEvent) {
            var oContext = oEvent.getSource().getBindingContext("tableModel");
            if (oContext) {
                this._markRowEdited(oContext.getPath());
                var oRow = oContext.getObject() || {};
                var oSource = oEvent.getSource();

                // Inline-only validation: red field, no popup
                var nShiftTime = this._toNumberSafe(oRow.ShiftTime);
                var nBreak = this._toNumberSafe(oRow.ZBREAK_TIME);
                var nPriority = parseFloat(oRow.ZpriorityOlUom) || 0;
                var nMaxAllowed = nShiftTime - nBreak;

                // if (nPriority > nMaxAllowed) {
                //     if (oSource && oSource.setValueState) {
                //         oSource.setValueState(ValueState.Error);
                //         oSource.setValueStateText(
                //             "Priority in Minutes (" + nPriority + ") cannot exceed Shift Time minus Planned Down Time (" + nMaxAllowed + ")."
                //         );
                //     }
                // } else {
                //     if (oSource && oSource.setValueState) {
                //         oSource.setValueState(ValueState.None);
                //         oSource.setValueStateText("");
                //     }
                // }
            }
        },

        onQuantityChange: function (oEvent) {
            var oContext = oEvent.getSource().getBindingContext("tableModel");
            if (oContext) {
                this._markRowEdited(oContext.getPath());

                // Validate total quantity against orderMengeLimit
                var inputModel = this.getView().getModel("inputModel");
                var tableModel = this.getView().getModel("tableModel");
                var nAllowed = this._toNumberSafe(inputModel.getProperty("/orderMengeLimit"));
                var nTotal = this._getTotalRowQuantity();
                var nRemaining = nAllowed - nTotal;

                var oSource = oEvent.getSource();
                if (nAllowed > 0 && nTotal > nAllowed) {
                    var sMsg = "Quantity exceeds total allowed quantity (Left: " + nRemaining.toFixed(3) + ")";
                    if (oSource && oSource.setValueState) {
                        oSource.setValueState(ValueState.Error);
                        oSource.setValueStateText(sMsg);
                    }
                    MessageBox.error(sMsg);
                    this._updateRemainingQuantity();
                    return;
                }

                // Shift limit / Speed validation
                var oRow = oContext.getObject() || {};
                var oValidation = this._validateRowTimes(oRow);
                if (!oValidation.valid) {
                    if (oSource && oSource.setValueState) {
                        oSource.setValueState(ValueState.Error);
                        oSource.setValueStateText(oValidation.message);
                    }
                    MessageBox.error(oValidation.message);
                } else {
                    // Clear any previous error state
                    if (oSource && oSource.setValueState) {
                        oSource.setValueState(ValueState.None);
                        oSource.setValueStateText("");
                    }
                }
                this._calculateOEE(oRow);
                this._calculateOverallOEE();
                tableModel.refresh(true);
                this._updateRemainingQuantity();
            }
        },

        // Qty Multiple (1+1) doesn't change the displayed Qty value - it only doubles
        // the quantity used for OEE and production/shift-time validation (see _getEffectiveQty).
        onQtyMultipleChange: function (oEvent) {
            var oContext = oEvent.getSource().getBindingContext("tableModel");
            if (!oContext) {
                return;
            }
            this._markRowEdited(oContext.getPath());

            var tableModel = this.getView().getModel("tableModel");
            var oRow = oContext.getObject() || {};
            var oSource = oEvent.getSource();

            var oValidation = this._validateRowTimes(oRow);
            if (!oValidation.valid) {
                if (oSource && oSource.setValueState) {
                    oSource.setValueState(ValueState.Error);
                    oSource.setValueStateText(oValidation.message);
                }
                MessageBox.error(oValidation.message);
            } else if (oSource && oSource.setValueState) {
                oSource.setValueState(ValueState.None);
                oSource.setValueStateText("");
            }

            this._calculateOEE(oRow);
            oContext.getModel().setProperty(oContext.getPath() + "/Oee", oRow.Oee);
            this._calculateOverallOEE();
            tableModel.refresh(true);
        },

        onEqpBreakdownChange: function (oEvent) {
            var oContext = oEvent.getSource().getBindingContext("tableModel");
            if (oContext) {
                this._markRowEdited(oContext.getPath());
            }
        },

        /**
         * Priority change handler - recompute total planned downtime for the row
         */
        onPriorityChange: function (oEvent) {
            var oSource = oEvent.getSource();
            var oContext = oSource.getBindingContext("tableModel");
            if (!oContext) return;
            this._recomputePlannedTotalAtPath(oContext.getPath());
            this._markRowEdited(oContext.getPath());
        },

        /**
         * Compute ZTOT_PLANNED_DT = the entered Break Time for a given model path (e.g. /rows/0)
         */
        _recomputePlannedTotalAtPath: function (sPath) {
            var tableModel = this.getView().getModel("tableModel");
            if (!tableModel || !sPath) return;
            var oRow = tableModel.getProperty(sPath) || {};
            var sBreak = String(oRow.ZBREAK_TIME || "0");
            tableModel.setProperty(sPath + "/ZTOT_PLANNED_DT", sBreak);
            tableModel.refresh(true);
        },

        _round2: function (vValue) {
            return Math.round(this._toNumberSafe(vValue) * 100) / 100;
        },

        /**
         * Break Time cumulative limit: 30 min for a 3-shift plant (ShiftDuration 480),
         * 45 min otherwise (2-shift, ShiftDuration 720). The server has the final word.
         */
        _getBreakTimeLimit: function () {
            var inputModel = this.getView().getModel("inputModel");
            var nShiftDuration = this._toNumberSafe(inputModel ? (inputModel.getProperty("/shiftDuration") || inputModel.getProperty("/ShiftDuration")) : 0);
            return nShiftDuration === 480 ? 30 : 45;
        },

        /**
         * Mother/child machines sharing one Break Time: this row's own ARBPL, the ARBPL
         * it gives Priority Of Other Line minutes to (if it's a mother), and any other row
         * whose Priority Of Other Line points back at this row's ARBPL (if it's a child).
         */
        _getBreakTimeGroupArbpls: function (oRow, aRows) {
            var sOwn = String((oRow && oRow.ARBPL) || "").trim().toUpperCase();
            var aGroup = sOwn ? [sOwn] : [];
            var sPriorityTarget = String((oRow && oRow.PRIORITY) || "").trim().toUpperCase();
            if (sPriorityTarget && sPriorityTarget !== "0" && aGroup.indexOf(sPriorityTarget) === -1) {
                aGroup.push(sPriorityTarget);
            }
            (aRows || []).forEach(function (r) {
                var sTarget = String((r && r.PRIORITY) || "").trim().toUpperCase();
                var sArbpl = String((r && r.ARBPL) || "").trim().toUpperCase();
                if (sTarget && sTarget === sOwn && sArbpl && aGroup.indexOf(sArbpl) === -1) {
                    aGroup.push(sArbpl);
                }
            });
            return aGroup;
        },

        /**
         * Client-side mirror of the server's Break Time validation (server check is final).
         * Skipped when blank/0. Returns an error message, or null if OK.
         */
        _validateBreakTime: function (oRow, nOverrideValue) {
            if (!oRow) {
                return null;
            }
            var nValue = this._round2(nOverrideValue !== undefined ? nOverrideValue : oRow.ZBREAK_TIME);
            if (!(nValue > 0)) {
                return null;
            }

            var tableModel = this.getView().getModel("tableModel");
            var aRows = (tableModel && tableModel.getProperty("/rows")) || [];
            var aGroup = this._getBreakTimeGroupArbpls(oRow, aRows);

            var nGroupEnteredOther = 0;
            var bOtherRowHasBreak = false;
            aRows.forEach(function (r) {
                if (r === oRow) {
                    return;
                }
                var sArbpl = String((r && r.ARBPL) || "").trim().toUpperCase();
                if (aGroup.indexOf(sArbpl) === -1) {
                    return;
                }
                var nOther = this._round2(r.ZBREAK_TIME);
                if (nOther > 0) {
                    bOtherRowHasBreak = true;
                    nGroupEnteredOther += nOther;
                }
            }, this);

            if (bOtherRowHasBreak && aGroup.length > 1) {
                return "Break time can be entered only once for mother/child machines.";
            }

            var nLimit = this._getBreakTimeLimit();
            var nBooked = this._toNumberSafe(oRow.ZBREAK_BOOKED);
            var nPrevSaved = this._toNumberSafe(oRow.ZBREAK_TIME_ORIG);
            var nTotal = this._round2(nBooked - nPrevSaved + nGroupEnteredOther + nValue);

            if (nTotal > nLimit) {
                return "Break time (" + nTotal + " min) exceeds the limit of " + nLimit + " min for machine " + (oRow.ARBPL || "") + ".";
            }
            return null;
        },

        onBreakTimeChange: function (oEvent) {
            var oSource = oEvent.getSource();
            var oContext = oSource.getBindingContext("tableModel");
            if (!oContext) {
                return;
            }

            var sPath = oContext.getPath();
            this._markRowEdited(sPath);
            this._recomputePlannedTotalAtPath(sPath);

            var tableModel = this.getView().getModel("tableModel");
            var oRow = oContext.getObject() || {};

            var sError = this._validateBreakTime(oRow);
            if (sError) {
                if (oSource && oSource.setValueState) {
                    oSource.setValueState(ValueState.Error);
                    oSource.setValueStateText(sError);
                }
                MessageBox.error(sError);
            } else if (oSource && oSource.setValueState) {
                oSource.setValueState(ValueState.None);
                oSource.setValueStateText("");
            }

            this._calculateOEE(oRow);
            tableModel.setProperty(sPath + "/Oee", oRow.Oee);
            this._calculateOverallOEE();
        },

        onShutdownComponentLiveChange: function (oEvent) {
            var oSource = oEvent.getSource();
            var oContext = oSource.getBindingContext("tableModel");
            if (!oContext) {
                return;
            }

            var oModel = oContext.getModel();
            var sPath = oContext.getPath();
            var oRow = oContext.getObject() || {};
            var sNewValue = oEvent.getParameter("value");
            var oValueBinding = oSource.getBinding("value");
            var sFieldPath = oValueBinding && oValueBinding.getPath ? oValueBinding.getPath() : "";

            if (sFieldPath) {
                oRow[sFieldPath] = sNewValue;
            }

            var nTotal =
                (parseFloat(oRow.ZEQP_BREAK_TOTAL) || 0) +
                (parseFloat(oRow.ZUTILITY_FAIL_DT) || 0) +
                (parseFloat(oRow.ZCUT_BLADE_DT) || 0) +
                (parseFloat(oRow.ZCHANGEOVER_DT) || 0) +
                (parseFloat(oRow.ZFILL_BULK_DT) || 0) +
                (parseFloat(oRow.ZPM_STOCK_DT) || 0);

            oModel.setProperty(sPath + "/ZTOT_DT", String(nTotal));

            // Quietly validate shift time limit (updating ValueState only, no popup)
            var oValidation = this._validateRowTimes(oRow);
            if (!oValidation.valid) {
                if (oSource && oSource.setValueState) {
                    oSource.setValueState(ValueState.Error);
                    oSource.setValueStateText(oValidation.message);
                }
            } else {
                if (oSource && oSource.setValueState) {
                    oSource.setValueState(ValueState.None);
                    oSource.setValueStateText("");
                }
            }

            this._calculateOEE(oRow);
            oModel.setProperty(sPath + "/Oee", oRow.Oee);
            this._calculateOverallOEE();

            // Mark row edited without forcing full row refresh during typing.
            if (!this._isSuperAdminMode(oRow) && oRow.Zflag !== "C") {
                // oModel.setProperty(sPath + "/Zflag", "U"); // Removed as per new backend logic
            }
        },

        /**
         * Helper: mark a tableModel row (by path or index) as edited so Zflag='U' is sent
         */
        _markRowEdited: function (sPathOrIndex) {
            var tableModel = this.getView().getModel("tableModel");
            if (!tableModel) return;

            // Accept either '/rows/2' or numeric index 2
            var sPath = sPathOrIndex;
            if (typeof sPathOrIndex === "number") {
                sPath = "/rows/" + sPathOrIndex;
            }

            try {
                var oRow = tableModel.getProperty(sPath);
                if (!oRow) return;
                // Do not override create ('C') or superadmin ('S') flags.
                if (!this._isSuperAdminMode(oRow) && oRow.Zflag !== "C") {
                    // oRow.Zflag = "U"; // Removed as per new backend logic
                }
                tableModel.setProperty(sPath, oRow);
                tableModel.refresh(true);
            } catch (e) { console.error(e); }
        },

        /**
         * Generic handler for dynamic/custom field changes (Custom1..Custom5)
         */
        onRowFieldChange: function (oEvent) {
            var oSource = oEvent.getSource();
            var oContext = oSource.getBindingContext("tableModel");
            if (!oContext) return;
            this._markRowEdited(oContext.getPath());
        },

        onTotDownTimeChange: function (oEvent) {
            var oContext = oEvent.getSource().getBindingContext("tableModel");
            if (oContext) {
                this._markRowEdited(oContext.getPath());
            }
        },

        /**
         * MOBILE CARD DETAIL VIEW METHODS
         */
        onMobileCardPress: function (oEvent) {
            var oItem = oEvent.getParameter("listItem") || oEvent.getSource();
            var oCtx = oItem && oItem.getBindingContext("tableModel");
            if (!oCtx) {
                return;
            }

            var bViewOnly = true;

            // If we're moving from a view-only state to an editable state or vice versa,
            // we might need to recreate the dialog to ensure bindings and visibility are fresh.
            if (this._mobileDetailDialog && this._mobileViewOnly !== bViewOnly) {
                this._mobileDetailDialog.destroy();
                this._mobileDetailDialog = null;
                this._mobileDynamicFieldsBox = null;
            }

            var oDialog = this._getMobileDetailDialog();
            this._refreshMobileDetailDynamicFields(bViewOnly);
            this._setMobileDialogViewOnly(bViewOnly);

            this._mobileActiveRowPath = oCtx.getPath();
            this._mobileViewOnly = bViewOnly;

            oDialog.bindElement({
                model: "tableModel",
                path: oCtx.getPath()
            });
            oDialog.open();
        },

        /**
         * Returns true if the row's entry timestamp is more than 4 hours ago.
         */
        _isRowOver4Hours: function (oRow) {
            // Super Admin can always edit
            if (this._isSuperAdminMode(oRow)) {
                return false;
            }

            var dEntry = this._buildEntryDateTimeFromRow(oRow);
            if (!dEntry) {
                return false;
            }

            var nDiffMs = (new Date()).getTime() - dEntry.getTime();
            return nDiffMs > (4 * 60 * 60 * 1000);
        },

        /**
         * Handle Change button click in mobile dialog
         */
        _handleMobileChangeAction: function () {
            var sPath = this._mobileActiveRowPath || "";
            var iRowIndex = parseInt(String(sPath).split("/").pop(), 10);

            if (isNaN(iRowIndex) || iRowIndex < 0) {
                MessageBox.warning("No active card selected.");
                return;
            }

            var tableModel = this.getView().getModel("tableModel");
            var aRows = tableModel.getProperty("/rows") || [];
            var oRow = aRows[iRowIndex];

            if (!oRow) {
                MessageBox.warning("Row data not found.");
                return;
            }

            var result = this._performChangeAction(oRow, iRowIndex);

            tableModel.setProperty("/rows", aRows);
            tableModel.refresh(true);

            if (result.success) {
                // Switch dialog to editable mode
                this._setMobileDialogViewOnly(false);
                this._refreshMobileDetailDynamicFields(false);
                this._mobileViewOnly = false;
                MessageToast.show(result.message);
            } else {
                MessageBox.error(result.message);
            }
        },

        _buildMobileDialogButtons: function () {
            var that = this;

            // Back button
            var oBackBtn = new Button({
                text: "Back",
                icon: "sap-icon://nav-back",
                press: function () {
                    that._mobileDetailDialog.close();
                }
            });

            // Change button (visible only when view-only)
            var oChangeBtn = new Button({
                id: this.createId("mobileDialogChangeBtn"),
                text: "Change",
                type: "Emphasized",
                visible: true, // Will be toggled dynamically
                press: function () {
                    that._handleMobileChangeAction();
                }
            });

            // Save button (hidden when view-only)
            var oSaveBtn = new Button({
                id: this.createId("mobileDialogSaveBtn"),
                text: "Save",
                type: "Accept",
                visible: true, // Will be toggled dynamically
                press: function () {
                    that.onSaveCurrentCard();
                }
            });

            return {
                back: oBackBtn,
                change: oChangeBtn,
                save: oSaveBtn
            };
        },

        /**
         * Toggle all editable inputs inside the mobile detail dialog and
         * show/hide the Change/Save buttons based on view-only mode.
         */
        _setMobileDialogViewOnly: function (bViewOnly) {
            if (!this._mobileDetailDialog) {
                return;
            }
            var bSubmitted = !!this.getView().getModel("configModel").getProperty("/isSubmitted");

            // Toggle Change button visibility (show only in view-only mode)
            var oChangeBtn = sap.ui.getCore().byId(this.createId("mobileDialogChangeBtn"));
            if (oChangeBtn) {
                oChangeBtn.setVisible(bViewOnly);
            }

            // Toggle Save button visibility (hide in view-only mode)
            var oSaveBtn = sap.ui.getCore().byId(this.createId("mobileDialogSaveBtn"));
            if (oSaveBtn) {
                oSaveBtn.setVisible(!bViewOnly);
            }

            // Set all Input controls inside the dialog content to non-editable
            var aContent = this._mobileDetailDialog.getContent();
            aContent.forEach(function (oContent) {
                if (oContent && oContent.findAggregatedObjects) {
                    var aInputs = oContent.findAggregatedObjects(true, function (oCtrl) {
                        return oCtrl.isA && oCtrl.isA("sap.m.Input");
                    });
                    aInputs.forEach(function (oInput) {
                        if (bViewOnly) {
                            oInput.setEditable(false);
                        } else if (!oInput.hasStyleClass || !oInput.hasStyleClass("zmcTableInputReadOnly")) {
                            oInput.setEditable(!bSubmitted);
                        }
                    });
                    var aCombos = oContent.findAggregatedObjects(true, function (oCtrl) {
                        return oCtrl.isA && oCtrl.isA("sap.m.ComboBox");
                    });
                    aCombos.forEach(function (oCombo) {
                        if (bViewOnly) {
                            oCombo.setEditable(false);
                        } else {
                            oCombo.setEditable(!bSubmitted);
                        }
                    });
                }
            });
        },

        _createMobileField: function (sLabel, sValuePath, mCfg) {
            mCfg = mCfg || {};
            var oBox = new VBox({ width: "100%" });
            oBox.addStyleClass("zmcMobileDetailField");
            oBox.addStyleClass("sapUiSmallMarginBottom");
            var oLabel = new Label({ text: sLabel });
            oLabel.addStyleClass("zmcMobileLbl");
            oBox.addItem(oLabel);
            var oInput = new Input({
                value: "{tableModel>" + sValuePath + "}",
                textAlign: mCfg.textAlign || "Begin",
                type: mCfg.type || "Text",
                editable: mCfg.editable !== undefined ? mCfg.editable : "{= !${configModel>/isSubmitted} }",
                width: "100%"
            });
            if (mCfg.readOnly) {
                oInput.addStyleClass("zmcTableInputReadOnly");
            }
            oInput.addStyleClass("zmcMobileDetailInput");
            oBox.addItem(oInput);
            if (mCfg.changeHandler) {
                oInput.attachChange(mCfg.changeHandler);
            }
            if (mCfg.liveChangeHandler) {
                oInput.attachLiveChange(mCfg.liveChangeHandler);
            }
            return oBox;
        },

        _createMobileRemarkField: function () {
            var oBox = new sap.m.VBox({ width: "100%" });
            oBox.addStyleClass("zmcMobileDetailField");
            oBox.addStyleClass("sapUiSmallMarginBottom");

            var oLabel = new sap.m.Label({ text: "Remark" });
            oLabel.addStyleClass("zmcMobileLbl");
            oBox.addItem(oLabel);

            var oInput = new sap.m.Input({
                value: "{= ${tableModel>Remarks} ? (${tableModel>Remarks}.length > 25 ? ${tableModel>Remarks}.substring(0,25) + '...' : ${tableModel>Remarks}) : '' }",
                showValueHelp: true,
                valueHelpOnly: true,
                valueHelpRequest: this.onRemarkPress.bind(this),
                tooltip: "{tableModel>Remarks}",
                editable: "{= !${configModel>/isSubmitted} && ${tableModel>editable} && !${tableModel>timeWindowExpired} }",
                textAlign: "Begin",
                width: "100%"
            });
            oInput.addStyleClass("zmcMobileDetailInput");
            oBox.addItem(oInput);
            return oBox;
        },

        _createMobileQtyMultipleField: function () {
            var oBox = new VBox({ width: "100%" });
            oBox.addStyleClass("zmcMobileDetailField");
            oBox.addStyleClass("sapUiSmallMarginBottom");

            var oLabel = new Label({ text: this.getText("qtyMultiple") });
            oLabel.addStyleClass("zmcMobileLbl");
            oBox.addItem(oLabel);

            var oSelect = new Select({
                selectedKey: "{tableModel>QUAN_MUL}",
                items: [
                    new Item({ key: "", text: "" }),
                    new Item({ key: "(1+1)", text: "(1+1)" }),
                    new Item({ key: "(N+29)", text: "(N+29)" })
                ],
                change: this.onQtyMultipleChange.bind(this),
                width: "100%",
                editable: "{= !${configModel>/isSubmitted} && ${tableModel>editable} && !${tableModel>timeWindowExpired} }"
            });
            oSelect.addStyleClass("zmcMobileDetailInput");
            oBox.addItem(oSelect);
            return oBox;
        },

        _createMobilePriorityDropdownField: function () {
            var oBox = new VBox({ width: "100%" });
            oBox.addStyleClass("zmcMobileDetailField");
            oBox.addStyleClass("sapUiSmallMarginBottom");

            var oLabel = new Label({ text: this.getText("priorityInOtherLine") });
            oLabel.addStyleClass("zmcMobileLbl");
            oBox.addItem(oLabel);

            var oCombo = new sap.m.ComboBox({
                selectedKey: "{tableModel>PRIORITY}",
                items: {
                    path: "tableModel>PriorityOptions",
                    templateShareable: false,
                    template: new sap.ui.core.ListItem({
                        key: "{tableModel>Arbpl}",
                        text: "{tableModel>Arbpl}",
                        additionalText: "{tableModel>KtextUp}"
                    })
                },
                width: "100%",
                showSecondaryValues: true,
                editable: "{= !${configModel>/isSubmitted} }",
                selectionChange: this.onPriorityDropdownChange.bind(this)
            });
            oCombo.addStyleClass("zmcMobileDetailInput");
            oBox.addItem(oCombo);
            return oBox;
        },

        _resourceDescFromObj: function (o) {
            if (!o) {
                return "";
            }
            return o.KtextUp || o.KTEXTUP || o.Ktextup || o.ArbplDesc || o.ARBPL_DESC || o.Arbpldesc || o.ArbplText || o.Descr || o.Description || "";
        },

        _getMobileDetailDialog: function () {
            if (this._mobileDetailDialog) {
                return this._mobileDetailDialog;
            }

            var oButtons = this._buildMobileDialogButtons();

            var oContent = new VBox({
                width: "100%",
                items: [
                    this._createMobileField("CRSSKU", "ZSKUGRCODECRS", { textAlign: "Begin", editable: false, readOnly: true }),
                    this._createMobileField("Resource", "ARBPL", { readOnly: false }),
                    this._createMobileField("Resource Description", "ARBPL_DESC", { readOnly: false }),
                    this._createMobileField(this.getText("plantHeader"), "WERKS", { textAlign: "Center", editable: false, readOnly: true }),
                    this._createMobileField(this.getText("qty"), "MENGE", { textAlign: "End", type: "Number", liveChangeHandler: this.onOEEDependentLiveChange.bind(this), changeHandler: this.onQuantityChange.bind(this) }),
                    this._createMobileQtyMultipleField(),
                    this._createMobileField(this.getText("eqpBreakdownNos"), "ZEQP_NO_DT", { textAlign: "End", type: "Number", changeHandler: this.onEqpBreakdownChange.bind(this) }),
                    this._createMobileField(this.getText("totalShutdownTime"), "ZTOT_DT", { textAlign: "End", type: "Number", editable: false, readOnly: true }),
                    this._createMobileField(this.getText("totalPlannedDownTime"), "ZTOT_PLANNED_DT", { textAlign: "End", editable: false, readOnly: true }),
                    this._createMobileField(this.getText("breakTime"), "ZBREAK_TIME", { textAlign: "End", type: "Number", liveChangeHandler: this.onOEEDependentLiveChange.bind(this), changeHandler: this.onBreakTimeChange.bind(this) }),
                    this._createMobilePriorityDropdownField(),
                    this._createMobileField(this.getText("priorityInMinutes"), "ZpriorityOlUom", { textAlign: "End", type: "Number", liveChangeHandler: this.onOEEDependentLiveChange.bind(this), changeHandler: this.onPriorityMinutesChange.bind(this), editable: "{= !${configModel>/isSubmitted} && ${tableModel>editable} && !${tableModel>timeWindowExpired} && ${tableModel>PRIORITY} !== '' && ${tableModel>PRIORITY} !== '0' && ${tableModel>PRIORITY} !== '0.00' && ${tableModel>PRIORITY} !== null }" }),
                    this._createMobileField(this.getText("totalEqpBreakdownTime"), "ZEQP_BREAK_TOTAL", { textAlign: "End", type: "Number", liveChangeHandler: this.onShutdownComponentLiveChange.bind(this), changeHandler: this.onShutdownComponentChange.bind(this) }),
                    this._createMobileField(this.getText("utilityFailureTime"), "ZUTILITY_FAIL_DT", { textAlign: "End", type: "Number", liveChangeHandler: this.onShutdownComponentLiveChange.bind(this), changeHandler: this.onShutdownComponentChange.bind(this) }),
                    this._createMobileField(this.getText("cuttingBladeChangeTime"), "ZCUT_BLADE_DT", { textAlign: "End", type: "Number", liveChangeHandler: this.onShutdownComponentLiveChange.bind(this), changeHandler: this.onShutdownComponentChange.bind(this) }),
                    this._createMobileField(this.getText("changeoverTime"), "ZCHANGEOVER_DT", { textAlign: "End", type: "Number", liveChangeHandler: this.onShutdownComponentLiveChange.bind(this), changeHandler: this.onShutdownComponentChange.bind(this) }),
                    this._createMobileField(this.getText("fillingBulkNotAvailableTime"), "ZFILL_BULK_DT", { textAlign: "End", type: "Number", liveChangeHandler: this.onShutdownComponentLiveChange.bind(this), changeHandler: this.onShutdownComponentChange.bind(this) }),
                    this._createMobileField(this.getText("pmStockOutAtShopFloorTime"), "ZPM_STOCK_DT", { textAlign: "End", type: "Number", liveChangeHandler: this.onShutdownComponentLiveChange.bind(this), changeHandler: this.onShutdownComponentChange.bind(this) }),
                    this._createMobileField(this.getText("shift"), "ZSHIFT", { textAlign: "Center", editable: false, readOnly: true }),
                    this._createMobileRemarkField(),
                    this._createMobileField("OEE %", "Oee", { textAlign: "End", editable: false, readOnly: true, visible: false })
                ]
            });
            oContent.addStyleClass("sapUiContentPadding");
            oContent.addStyleClass("zmcMobileDetailForm");
            this._mobileDynamicFieldsBox = new VBox({ width: "100%" });
            oContent.addItem(this._mobileDynamicFieldsBox);

            this._mobileDetailDialog = new Dialog({
                title: "Resource Details",
                stretch: true,
                contentWidth: "100%",
                contentHeight: "100%",
                verticalScrolling: true,
                horizontalScrolling: false,
                content: [oContent],
                customHeader: new Bar({
                    contentLeft: [oButtons.back],
                    contentRight: [oButtons.change, oButtons.save]
                })
            });
            this._mobileDetailDialog.addStyleClass("zmcMobileDetailDialog");
            this.getView().addDependent(this._mobileDetailDialog);
            return this._mobileDetailDialog;
        },

        onSaveCurrentCard: function () {
            if (!this._validateHeaderFields()) {
                MessageBox.error(this.getText("fillAllRequired"));
                return;
            }

            var sPath = this._mobileActiveRowPath || "";
            var iRowIndex = parseInt(String(sPath).split("/").pop(), 10);
            if (isNaN(iRowIndex) || iRowIndex < 0) {
                MessageBox.warning("No active card selected to save.");
                return;
            }

            var tableModel = this.getView().getModel("tableModel");
            var aRows = tableModel.getProperty("/rows") || [];
            var oRow = aRows[iRowIndex];

            if (oRow && !this._validateEqpBreakdown(oRow)) {
                // MessageBox.error(this.getText ? this.getText("eqpBreakdownValidationError") : "Eqp Brk Down and Total Equipment Breakdown Time must both be filled or both be empty.");
                MessageBox.error(this.getText ? this.getText("Eqp Brk Down and Total Equipment Breakdown Time must both be filled or both be empty.") : "Eqp Brk Down and Total Equipment Breakdown Time must both be filled or both be empty.");
                return;
            }

            if (oRow) {
                var oRowValidation = this._validateRowTimes(oRow);
                if (!oRowValidation.valid) {
                    MessageBox.error(oRowValidation.message);
                    return;
                }
            }

            // Priority in Minutes is validated inside _validateRowTimes (_checkPriority) above.

            var sQuanMulMixError = this._checkQuanMulMix(aRows);
            if (sQuanMulMixError) {
                MessageBox.error(sQuanMulMixError);
                return;
            }

            if (oRow) {
                var sBreakTimeError = this._validateBreakTime(oRow);
                if (sBreakTimeError) {
                    MessageBox.error(sBreakTimeError);
                    return;
                }
            }

            var aAllPayloads = this._buildSubmissionRows();
            var oPayload = aAllPayloads[iRowIndex];
            if (!oPayload) {
                MessageBox.warning("No data found for selected card.");
                return;
            }

            var oModel = this._getODataModel();
            sap.ui.core.BusyIndicator.show(0);
            oModel.create("/OrderheaderSet", oPayload, {
                success: function () {
                    sap.ui.core.BusyIndicator.hide();

                    // Clear cache to force refresh on next F4 search
                    this._orderSetCache = [];

                    MessageToast.show("Card saved successfully.");
                }.bind(this),
                error: function (oError) {
                    sap.ui.core.BusyIndicator.hide();
                    var sMsg = "Save failed.";
                    try {
                        var oResponse = JSON.parse(oError.responseText);
                        if (oResponse && oResponse.error && oResponse.error.message && oResponse.error.message.value) {
                            sMsg = oResponse.error.message.value;
                        }
                    } catch (e) { }
                    MessageBox.error(sMsg, { title: "Error" });
                }.bind(this)
            });
        },

        _refreshMobileDetailDynamicFields: function (bViewOnly) {
            if (!this._mobileDynamicFieldsBox) {
                return;
            }

            this._mobileDynamicFieldsBox.removeAllItems();
            var aColumns = this.getView().getModel("columnConfig").getProperty("/columns") || [];

            for (var i = 0; i < aColumns.length; i++) {
                var oCol = aColumns[i] || {};
                if (!oCol.visible || !oCol.label) {
                    continue;
                }

                this._mobileDynamicFieldsBox.addItem(
                    this._createMobileField(oCol.label, "Custom" + (i + 1), {
                        changeHandler: bViewOnly ? null : this.onRowFieldChange.bind(this),
                        editable: bViewOnly ? false : "{= ${configModel>/isDynamicEditable} && !${configModel>/isSubmitted} && ${tableModel>editable} && !${tableModel>timeWindowExpired} }"
                    })
                );
            }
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

            if (this.getView().getModel("configModel").getProperty("/hasExpiredRows") && !this._isSuperAdminMode()) {
                MessageBox.error(this.getText ? this.getText("entryWindowClosedError") : "4 hours exceeded. Please contact admin.");
                return;
            }

            // Validate total quantity before saving
            var inputModel = this.getView().getModel("inputModel");
            var nAllowedQty = this._toNumberSafe(inputModel.getProperty("/orderMengeLimit"));
            var nTotalQty = this._getTotalRowQuantity();
            if (nAllowedQty > 0 && nTotalQty > nAllowedQty) {
                var nLeft = nAllowedQty - nTotalQty;
                MessageBox.error("Quantity exceeds limit (Left: " + nLeft.toFixed(3) + ")");
                return;
            }

            // Validate shift time limits for each row before saving
            for (var i = 0; i < rows.length; i++) {
                var oRowValidation = this._validateRowTimes(rows[i]);
                if (!oRowValidation.valid) {
                    MessageBox.error(oRowValidation.message + " (Row " + (i + 1) + ")");
                    return;
                }
            }

            var sQuanMulMixError = this._checkQuanMulMix(rows);
            if (sQuanMulMixError) {
                MessageBox.error(sQuanMulMixError);
                return;
            }

            for (var i = 0; i < rows.length; i++) {
                var sBreakTimeError = this._validateBreakTime(rows[i]);
                if (sBreakTimeError) {
                    MessageBox.error(sBreakTimeError + " (Row " + (i + 1) + ")");
                    return;
                }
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
        onDisplayData: function () {
            this._loadDisplayDataForCurrentInput(true);
        },

        _clearTableData: function () {
            var oTableModel = this.getView().getModel("tableModel");
            if (oTableModel) {
                oTableModel.setProperty("/rows", []);
                oTableModel.setProperty("/hasSelection", false);
                oTableModel.setProperty("/selectedRowIndex", -1);
                oTableModel.setProperty("/hasRows", false);
                oTableModel.refresh(true);
            }
            var oColumnConfig = this.getView().getModel("columnConfig");
            if (oColumnConfig) {
                oColumnConfig.setProperty("/columns", []);
            }
            var oConfigModel = this.getView().getModel("configModel");
            if (oConfigModel) {
                oConfigModel.setProperty("/hasExpiredRows", false);
                oConfigModel.setProperty("/selectedRowExpired", false);
            }
            setTimeout(function () {
                this._syncDynamicColumns();
            }.bind(this), 0);
        },

        _loadDisplayDataForCurrentInput: function (bShowValidationError) {
            var oInput = this.getView().getModel("inputModel");
            var sMatnr = oInput.getProperty("/MATNR") || "";
            var sAufnr = oInput.getProperty("/AUFNR") || "";
            var sBudat = oInput.getProperty("/Budat") || "";
            var sWerks = oInput.getProperty("/WERKS") || "";

            console.log("DEBUG: _loadDisplayDataForCurrentInput called with:", {
                Matnr: sMatnr, Aufnr: sAufnr, Budat: sBudat, Werks: sWerks
            });

            if (!sMatnr || !sAufnr || !sBudat || !sWerks) {
                if (bShowValidationError) {
                    MessageBox.error(this.getText ? this.getText("fillDisplayDataFields") : "Please enter Posting Date, Material Code, Plant and Process Order before displaying data.");
                }
                return;
            }

            this._clearTableData();

            var sCharg = oInput ? oInput.getProperty("/CHARG") : "";
            var sKaptprog = oInput ? oInput.getProperty("/KAPTPROG") : "";
            var oCachedOrder = (this._orderSetCache || []).find(function (oOrder) {
                var bAufnr = String(oOrder.Aufnr || oOrder.AUFNR || "") === String(sAufnr || "");
                var sOrderCharg = String(oOrder.Charg || oOrder.CHARG || oOrder.Charrg || oOrder.CHARRG || "");
                var bCharg = !sCharg || !sOrderCharg || sOrderCharg === String(sCharg);
                return bAufnr && bCharg;
            });
            if (!sKaptprog && oCachedOrder) {
                sKaptprog = oCachedOrder.Kaptprog || oCachedOrder.KAPTPROG || oCachedOrder.ZSHIFT || oCachedOrder.Zshift || "";
            }
            if (oCachedOrder) {
                this._setSuperAdminMode(this._isSuperAdminFlag(this._getBackendZflag(oCachedOrder)));
            }

            // The backend implements GET_EXPANDED_ENTITY for MultilevelSet — perform a key read with $expand
            var oModel = this._getODataModel();
            var mKey = {
                Matnr: sMatnr,
                Aufnr: sAufnr,
                Budat: sBudat,
                Werks: sWerks
            };
            if (sCharg) {
                mKey.Charg = sCharg;
            }
            if (sKaptprog) {
                mKey.Kaptprog = sKaptprog;
            }
            var sKey = oModel.createKey("MultilevelSet", mKey);
            var sPath = "/" + sKey;

            sap.ui.core.BusyIndicator.show(0);
            oModel.read(sPath, {
                urlParameters: {
                    "$expand": "ORDERNAV1,MULTINAV",
                    "ts": new Date().getTime() // Cache-buster
                },
                success: function (oData) {
                    console.log("MultilevelSet Refresh Success:", oData);
                    if (this._isSuperAdminFlag(this._getBackendZflag(oData))) {
                        this._setSuperAdminMode(true);
                    }
                    var aMulti = (oData.MULTINAV && oData.MULTINAV.results) ? oData.MULTINAV.results : [];
                    if (!aMulti.length) {
                        this._loadDisplayDataFromRowSetFallback(sMatnr, sWerks, sAufnr);
                        return;
                    }

                    sap.ui.core.BusyIndicator.hide();

                    var sHeaderZflag = this._getBackendZflag(oData);
                    var bIsSuperAdmin = this._isSuperAdminMode() || this._isSuperAdminFlag(sHeaderZflag);
                    this._setSuperAdminMode(bIsSuperAdmin);

                    // oData will contain expanded navigation properties ORDERNAV1 and MULTINAV
                    var oMLModel = new JSONModel(oData);
                    this.getView().setModel(oMLModel, "multiLevelModel");

                    // Build table rows from MULTINAV (order headers) and map dynamic columns from ORDERNAV1 (order items)
                    var aItems = (oData.ORDERNAV1 && oData.ORDERNAV1.results) ? oData.ORDERNAV1.results : [];

                    // Build posnr -> fieldname map (for column labels)
                    var oPosMap = {};
                    aItems.forEach(function (it) {
                        if (!it.Posnr) { return; }
                        var n = parseInt(it.Posnr, 10);
                        if (isNaN(n)) { return; }
                        var idx = Math.floor(n / 10) - 1; // 10->0,20->1
                        if (idx >= 0) {
                            oPosMap[idx] = it.Fieldname || oPosMap[idx];
                        }
                    });

                    // Update columnConfig dynamic slots
                    var oColumnConfig = this.getView().getModel("columnConfig");

                    var maxIdx = -1;
                    Object.keys(oPosMap).forEach(function (k) {
                        maxIdx = Math.max(maxIdx, parseInt(k, 10));
                    });

                    // Completely rebuild aColumns purely from backend data (oPosMap)
                    // This ensures columns are strictly isolated to the current Process Order
                    var aColumns = [];
                    for (var i = 0; i <= maxIdx; i++) {
                        aColumns[i] = { slotKey: "Custom" + (i + 1), key: "", label: "", visible: false, posnr: String((i + 1) * 10) };
                        if (oPosMap[i]) {
                            aColumns[i].label = oPosMap[i];
                            aColumns[i].visible = true;
                            aColumns[i].key = "DYN" + (i + 1);
                        }
                    }
                    oColumnConfig.setProperty("/columns", aColumns);

                    // Filter out rows where ZtdegSp is empty/null/undefined
                    var aFilteredMulti = aMulti.filter(function (hdr) {
                        var speed = hdr.ZtdegSp || hdr.Ztdegsp || hdr.ZTDEGSP;
                        return speed !== undefined && speed !== null && String(speed).trim() !== "";
                    });

                    // Map MULTINAV rows -> tableModel rows
                    var aRows = aFilteredMulti.map(function (hdr) {
                        var row = {};

                        // Map common fields (normalize names)
                        row.ZtdegSp = hdr.ZtdegSp || hdr.Ztdegsp || hdr.ZTDEGSP || "0";
                        row.ShiftTime = hdr.ShiftTime || hdr.Shifttime || hdr.SHIFTTIME || "";
                        row.ZSKUGRCODECRS = hdr.Zskugrcodecrs || hdr.ZSKUGRCODECRS || "";
                        row.ARBPL = hdr.Arbpl || hdr.ARBPL || "";
                        row.ARBPL_DESC = this._resourceDescFromObj(hdr);
                        row.WERKS = hdr.Werks || hdr.WERKS || "";
                        row.MENGE = hdr.Menge || hdr.MENGE || "0";
                        var sHdrQuanMul = hdr.QuanMul || hdr.QUAN_MUL;
                        row.QUAN_MUL = sHdrQuanMul === "X" ? "(1+1)" : (sHdrQuanMul === "Y" ? "(N+29)" : "");
                        row.ZEQP_NO_DT = hdr.ZeqpNoDt || hdr.ZeqpNoDt || hdr.ZeqpNoDt || "0";
                        row.ZTOT_DT = hdr.ZtotDt || hdr.ZtotDt || hdr.ZtotDt || "0";
                        row.ZBREAK_TIME = String(parseFloat(hdr.ZbreakTime || 0) || "");
                        row.PRIORITY = hdr.ZpriorityOl || hdr.ZpriorityOl || "0";
                        row.ZpriorityOlUom = hdr.ZpriorityOlUom || hdr.ZpriorityOlUom || "0";
                        row.ZTOT_PLANNED_DT = row.ZBREAK_TIME || "0";
                        row.ZBREAK_TIME_ORIG = this._toNumberSafe(row.ZBREAK_TIME);
                        row.ZEQP_BREAK_TOTAL = hdr.ZeqpBt || hdr.ZeqpBt || "0";
                        row.ZUTILITY_FAIL_DT = hdr.ZeqpFailure || hdr.ZeqpFailure || "0";
                        row.ZCUT_BLADE_DT = hdr.ZcuttingBlCh || hdr.ZcuttingBlCh || "0";
                        row.ZCHANGEOVER_DT = hdr.Zchangeovr || hdr.Zchangeovr || "0";
                        row.ZFILL_BULK_DT = hdr.ZfillBulk || hdr.ZfillBulk || "0";
                        row.ZPM_STOCK_DT = hdr.ZpmStk || hdr.ZpmStk || "0";
                        row.ZSHIFT = hdr.Kaptprog || hdr.Zshift || "";
                        row.KTEXTUP = hdr.KtextUp || hdr.KTEXTUP || "";
                        row.Remarks = hdr.Remarks || hdr.REMARKS || "";
                        row.Oee = hdr.Oee || hdr.OEE || oData.Oee || oData.OEE || "";
                        row.Budat = hdr.Budat || hdr.BUDAT || "";
                        row.CPUTM_MKPF = this && this._normalizeODataTimeDuration
                            ? this._normalizeODataTimeDuration(hdr.CputmMkpf || hdr.CPUTM_MKPF || hdr.CputmMrkpf || hdr.CPUTM_MRKPF || "")
                            : (hdr.CputmMkpf || hdr.CPUTM_MKPF || hdr.CputmMrkpf || hdr.CPUTM_MRKPF || "");
                        row.MOSID = String(hdr.Mosid || hdr.MOSID || "");
                        row.KAPID = String(hdr.Kapid || hdr.KAPID || "");

                        // Preserve creation metadata so it can be sent back on updates
                        row.ZcreatedDate = (hdr.ZcreatedDate !== undefined) ? hdr.ZcreatedDate : (hdr.ZCREATEDDATE !== undefined ? hdr.ZCREATEDDATE : null);
                        row.ZcreatedTime = (hdr.ZcreatedTime !== undefined) ? hdr.ZcreatedTime : (hdr.ZCREATEDTIME !== undefined ? hdr.ZCREATEDTIME : "");

                        // Preserve backend flag (superadmin marker) so change/edit logic can inspect it
                        row.Zflag = this._getBackendZflag(hdr) || (bIsSuperAdmin ? "S" : "");

                        // Rows open locked; Change action enables editing after the time check passes.
                        row.editable = false;

                        // initialize dynamic slots
                        for (var c = 1; c <= 5; c++) { row["Custom" + c] = ""; }

                        // Find ORDERNAV1 entries for this work center (Arbpl)
                        var related = aItems.filter(function (it) {
                            return (it.Arbpl || it.ARBPL) === (hdr.Arbpl || hdr.ARBPL);
                        });
                        related.forEach(function (it) {
                            var n = parseInt(it.Posnr, 10);
                            if (isNaN(n)) { return; }
                            var idx = Math.floor(n / 10) - 1;
                            if (idx >= 0) {
                                row["Custom" + (idx + 1)] = it.Value || it.VALUE || "";
                            }
                        });

                        return row;
                    }.bind(this));

                    var oTableModel = this.getView().getModel("tableModel");

                    // Compute time-window expired flag per row (apply 4-hour rule now)
                    // Compute flags
                    var anyExpired = false;
                    aRows.forEach(function (r) {
                        r.timeWindowExpired = this._isRowExpired(r);
                        if (r.timeWindowExpired) {
                            anyExpired = true;
                            r.editable = false;
                        }
                    }.bind(this));

                    oTableModel.setProperty("/rows", aRows);
                    oTableModel.setProperty("/hasSelection", false);
                    oTableModel.setProperty("/hasRows", (aRows && aRows.length) ? true : false);
                    this._refreshRowPriorityOptions();
                    this._calculateOverallOEE();
                    oTableModel.refresh(true);

                    var configModel = this.getView().getModel("configModel");
                    configModel.setProperty("/hasExpiredRows", bIsSuperAdmin ? false : anyExpired);
                    configModel.setProperty("/selectedRowExpired", false);

                    if (anyExpired && !bIsSuperAdmin) {
                        try { this._showTimeExpiredDialog(); } catch (e) { /* ignore */ }
                    }

                    // Ensure order Menge (orderMengeLimit) is set even when data is loaded via MultilevelSet
                    var inputModel = this.getView().getModel("inputModel");
                    // Try to fetch the OrderSet record to capture header Menge
                    var sCharg = inputModel ? inputModel.getProperty("/CHARG") : "";
                    this._fetchOrderByMaterialPlantBatch(sMatnr, sWerks, sAufnr, sCharg).then(function (oOrder) {
                        try {
                            inputModel.setProperty("/orderMengeLimit", this._toNumberSafe(oOrder && (oOrder.Menge || oOrder.MENGE)));
                            inputModel.setProperty("/shiftDuration", this._toNumberSafe(oOrder && (oOrder.ShiftDuration || oOrder.Shiftduration || oOrder.ShiftTime || oOrder.Shifttime || 0)));
                            // If AUFNR isn't set in inputModel, populate from order
                            if (!inputModel.getProperty("/AUFNR")) {
                                inputModel.setProperty("/AUFNR", oOrder && (oOrder.Aufnr || oOrder.AUFNR) || inputModel.getProperty("/AUFNR"));
                            }
                        } catch (e) {
                            inputModel.setProperty("/orderMengeLimit", 0);
                        }
                    }.bind(this)).catch(function () {
                        // Ignore — orderMengeLimit remains as previously set (or 0)
                    }).finally(function () {
                        this._updateRemainingQuantity();
                    }.bind(this));

                    setTimeout(function () {
                        this._syncDynamicColumns();
                    }.bind(this), 0);
                    MessageToast.show(this.getText ? this.getText("displayDataLoaded") : "Display data loaded");
                }.bind(this),
                error: function (oErr) {
                    console.warn("MultilevelSet read failed, trying RowSet fallback.", oErr);
                    this._loadDisplayDataFromRowSetFallback(sMatnr, sWerks, sAufnr);
                }.bind(this)
            });
        },

        _loadDisplayDataFromRowSetFallback: function (sMatnr, sWerks, sAufnr, sCharg) {
            var that = this;
            var inputModel = this.getView().getModel("inputModel");
            if (!sCharg) {
                sCharg = inputModel ? inputModel.getProperty("/CHARG") : "";
            }
            var sBudat = inputModel ? inputModel.getProperty("/Budat") : "";
            var sFilter = "Matnr eq '" + sMatnr + "' and Werks eq '" + sWerks + "' and Aufnr eq '" + sAufnr + "'";
            if (sBudat) {
                // OData v2 $filter requires datetime literal for Edm.DateTime fields
                var sBudatLiteral = "datetime'" + sBudat + "T00:00:00'";
                sFilter += " and Budat eq " + sBudatLiteral;
            }
            if (sCharg) {
                sFilter += " and Charg eq '" + sCharg + "'";
            }
            var sKaptprog = inputModel ? inputModel.getProperty("/KAPTPROG") : "";
            if (!sKaptprog) {
                var oCachedOrder = (this._orderSetCache || []).find(function (oOrder) {
                    return String(oOrder.Aufnr || oOrder.AUFNR || "") === String(sAufnr);
                });
                if (oCachedOrder) {
                    sKaptprog = oCachedOrder.Kaptprog || oCachedOrder.KAPTPROG || "";
                }
            }
            if (sKaptprog) {
                sFilter += " and Kaptprog eq '" + sKaptprog + "'";
            }

            this._getODataModel().read("/RowSet", {
                urlParameters: { "$filter": sFilter },
                success: function (oData) {
                    sap.ui.core.BusyIndicator.hide();
                    var aResults = (oData && oData.results) ? oData.results : [];

                    if (!aResults.length) {
                        MessageToast.show("No data found in RowSet.");
                        return;
                    }

                    that._rowSetCache = aResults;

                    // Filter out rows where ZtdegSp is empty/null/undefined
                    var aFilteredResults = aResults.filter(function (oRow) {
                        var speed = oRow.ZtdegSp || oRow.Ztdegsp || oRow.ZTDEGSP;
                        return speed !== undefined && speed !== null && String(speed).trim() !== "";
                    });

                    var aRows = aFilteredResults.map(function (oRow, iIndex) {
                        var stamp = that._getRowSetStampFields(oRow);
                        var row = {
                            lineNo: iIndex + 1,
                            selected: false,
                            expanded: false,
                            ZtdegSp: oRow.ZtdegSp || oRow.Ztdegsp || oRow.ZTDEGSP || "0",
                            ShiftTime: oRow.ShiftTime || oRow.Shifttime || oRow.SHIFTTIME || "",
                            ZSKUGRCODECRS: oRow.Zskugrdecrs || oRow.Zskugrcodecrs || "",
                            ARBPL: oRow.Arbpl || oRow.ARBPL || "",
                            ARBPL_DESC: that._resourceDescFromObj(oRow),
                            WERKS: oRow.Werks || sWerks,
                            KTEXTUP: oRow.KtextUp || "",
                            Remarks: oRow.Remarks || oRow.REMARKS || "",
                            Oee: oRow.Oee || oRow.OEE || "",
                            // Preserve backend flags so change/edit logic can inspect them
                            Zflag: that._getBackendZflag(oRow) || (that._isSuperAdminMode() ? "S" : ""),
                            ZcreatedDate: (oRow.ZcreatedDate !== undefined) ? oRow.ZcreatedDate : (oRow.ZCREATEDDATE !== undefined ? oRow.ZCREATEDDATE : null),
                            ZcreatedTime: (oRow.ZcreatedTime !== undefined) ? oRow.ZcreatedTime : (oRow.ZCREATEDTIME !== undefined ? oRow.ZCREATEDTIME : ""),
                            MENGE: oRow.Menge ? String(parseFloat(oRow.Menge)) : "",
                            QUAN_MUL: (oRow.QuanMul || oRow.QUAN_MUL) === "X" ? "(1+1)" : ((oRow.QuanMul || oRow.QUAN_MUL) === "Y" ? "(N+29)" : ""),
                            ZEQP_NO_DT: oRow.ZeqpNoDt ? String(parseFloat(oRow.ZeqpNoDt)) : "",
                            ZTOT_DT: oRow.ZtotDt ? String(parseFloat(oRow.ZtotDt)) : "",
                            ZBREAK_TIME: String(parseFloat(oRow.ZbreakTime || 0) || ""),
                            ZBREAK_TIME_ORIG: parseFloat(oRow.ZbreakTime || 0),
                            ZPL_DT: oRow.ZplDt ? String(parseFloat(oRow.ZplDt)) : "",
                            PRIORITY: oRow.ZpriorityOl ? String(oRow.ZpriorityOl) : "",
                            ZpriorityOlUom: oRow.ZpriorityOlUom ? String(parseFloat(oRow.ZpriorityOlUom)) : "",
                            ZTOT_PLANNED_DT: String(parseFloat(oRow.ZbreakTime || 0) || 0),
                            ZEQP_BREAK_TOTAL: oRow.ZeqpBt ? String(parseFloat(oRow.ZeqpBt)) : "",
                            ZUTILITY_FAIL_DT: oRow.ZeqpFailure ? String(parseFloat(oRow.ZeqpFailure)) : "",
                            ZCUT_BLADE_DT: oRow.ZcuttingBlCh ? String(parseFloat(oRow.ZcuttingBlCh)) : "",
                            ZCHANGEOVER_DT: oRow.Zchangeovr ? String(parseFloat(oRow.Zchangeovr)) : "",
                            ZFILL_BULK_DT: oRow.ZfillBulk ? String(parseFloat(oRow.ZfillBulk)) : "",
                            ZPM_STOCK_DT: oRow.ZpmStk ? String(parseFloat(oRow.ZpmStk)) : "",
                            ZSHIFT: oRow.Kaptprog || "",
                            Budat: oRow.Budat || oRow.BUDAT || "",
                            CPUTM_MKPF: stamp.cputmMkpf,
                            MOSID: stamp.mosid,
                            KAPID: stamp.kapid
                        };

                        // Rows open locked; Change action enables editing after the time check passes.
                        row.editable = false;

                        return row;
                    });

                    var oTableModel = that.getView().getModel("tableModel");

                    // Compute time-window expired flag per row (apply 4-hour rule now)
                    var now = new Date();
                    var bIsSuperAdmin = that._isSuperAdminMode() || aRows.some(function (r) {
                        return that._isSuperAdminFlag(that._getBackendZflag(r));
                    });
                    that._setSuperAdminMode(bIsSuperAdmin);
                    var anyExpired = false;
                    aRows.forEach(function (r) {
                        try {
                            if (bIsSuperAdmin || that._isSuperAdminFlag(that._getBackendZflag(r))) {
                                r.timeWindowExpired = false;
                                return;
                            }
                            var dEntry = that._buildEntryDateTimeFromRow(r);
                            if (!dEntry) { r.timeWindowExpired = false; return; }
                            var diffHours = (now.getTime() - dEntry.getTime()) / (1000 * 60 * 60);
                            r.timeWindowExpired = (diffHours > 4);
                            if (r.timeWindowExpired) { anyExpired = true; }
                        } catch (e) {
                            r.timeWindowExpired = false;
                        }
                    });

                    oTableModel.setProperty("/rows", aRows);
                    oTableModel.setProperty("/hasSelection", false);
                    oTableModel.setProperty("/selectedRowIndex", -1);
                    oTableModel.setProperty("/hasRows", (aRows && aRows.length) ? true : false);
                    that._refreshRowPriorityOptions();

                    // Explicitly clear any existing custom columns because this fallback
                    // means the backend returned no custom columns for this Process Order.
                    that.getView().getModel("columnConfig").setProperty("/columns", []);

                    setTimeout(function () {
                        that._syncDynamicColumns();
                    }, 0);

                    oTableModel.refresh(true);

                    var configModel = that.getView().getModel("configModel");
                    configModel.setProperty("/hasExpiredRows", bIsSuperAdmin ? false : anyExpired);
                    configModel.setProperty("/selectedRowExpired", false);

                    // Ensure order Menge is set when loading RowSet fallback
                    var inputModel = that.getView().getModel("inputModel");
                    var sCharg = inputModel ? inputModel.getProperty("/CHARG") : "";
                    that._fetchOrderByMaterialPlantBatch(sMatnr, sWerks, sAufnr, sCharg).then(function (oOrder) {
                        try {
                            inputModel.setProperty("/orderMengeLimit", that._toNumberSafe(oOrder && (oOrder.Menge || oOrder.MENGE)));
                            inputModel.setProperty("/shiftDuration", that._toNumberSafe(oOrder && (oOrder.ShiftDuration || oOrder.Shiftduration || oOrder.ShiftTime || oOrder.Shifttime || 0)));
                            if (!inputModel.getProperty("/AUFNR")) {
                                inputModel.setProperty("/AUFNR", oOrder && (oOrder.Aufnr || oOrder.AUFNR) || inputModel.getProperty("/AUFNR"));
                            }
                        } catch (e) {
                            inputModel.setProperty("/orderMengeLimit", 0);
                        }
                    }).catch(function () {
                        // ignore
                    }).finally(function () {
                        that._updateRemainingQuantity();
                    });

                    MessageToast.show("Multilevel empty. Loaded fallback data from RowSet.");
                },
                error: function (oErr) {
                    sap.ui.core.BusyIndicator.hide();
                    MessageBox.error(that.getText ? that.getText("failedFetchMultiLevel") : "Failed to fetch MultiLevelSet with expand.");
                    console.error("RowSet fallback failed:", oErr);
                }
            });
        },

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

            for (var i = 0; i < rows.length; i++) {
                if (!this._validateEqpBreakdown(rows[i])) {
                    MessageBox.error(this.getText ? this.getText("Eqp Brk Down and Total Equipment Breakdown Time must both be filled or both be empty.") : "Eqp Brk Down and Total Equipment Breakdown Time must both be filled or both be empty (Row " + (i + 1) + ").");
                    return;
                }
            }

            for (var i = 0; i < rows.length; i++) {
                var oRowValidation = this._validateRowTimes(rows[i]);
                if (!oRowValidation.valid) {
                    MessageBox.error(oRowValidation.message + " (Row " + (i + 1) + ")");
                    return;
                }
            }

            // Priority in Minutes is validated inside _validateRowTimes (_checkPriority) above.

            var sQuanMulMixError = this._checkQuanMulMix(rows);
            if (sQuanMulMixError) {
                MessageBox.error(sQuanMulMixError);
                return;
            }

            for (var i = 0; i < rows.length; i++) {
                var sBreakTimeError = this._validateBreakTime(rows[i]);
                if (sBreakTimeError) {
                    MessageBox.error(sBreakTimeError + " (Row " + (i + 1) + ")");
                    return;
                }
            }

            // Validate Operating Time Quantity vs Max achievable quantity for each row
            var inputModel = this.getView().getModel("inputModel");
            var sShiftDuration = this._toNumberSafe(inputModel ? (inputModel.getProperty("/shiftDuration") || inputModel.getProperty("/ShiftDuration")) : 0);
            for (var i = 0; i < rows.length; i++) {
                var oRow = rows[i];
                var nQty = this._getEffectiveQty(oRow);
                var nSpeed = this._toNumberSafe(oRow.ZTDEGSP || oRow.ZtdegSp || oRow.Ztdegsp);
                var nShutdown = this._toNumberSafe(oRow.ZTOT_DT);
                var nBreak = this._toNumberSafe(oRow.ZBREAK_TIME);
                var nShiftTime = this._toNumberSafe(oRow.ShiftTime);
                var nPriority = this._toNumberSafe(oRow.ZpriorityOlUom);

                if (nSpeed > 0 && nQty > 0) {
                    var nLoadtime = nShiftTime - nPriority;
                    var nOperatingTime = nLoadtime - nShutdown - nBreak;

                    if (nOperatingTime > 0) {
                        var nTotalQty = nSpeed * nOperatingTime;
                        if (nQty > nTotalQty) {
                            MessageBox.error("Operating time Qty Exceeds (Row " + (i + 1) + ")");
                            return;
                        }
                    }
                }
            }

            // Mother/child check for Priority of Other Line: a mother row gives
            // ZpriorityOlUom minutes to the line in its PRIORITY field. The child rows
            // (same ARBPL as that PRIORITY) must fit their production time
            // (MENGE / design speed) + total shutdown within those priority minutes,
            // and within the shift duration. Break Time is validated separately
            // (see _validateBreakTime) and no longer deducted here.
            var mPriorityMins = {};
            for (var i = 0; i < rows.length; i++) {
                var sMotherTarget = String(rows[i].PRIORITY || "").trim().toUpperCase();
                var nMotherMins = this._toNumberSafe(rows[i].ZpriorityOlUom);
                if (sMotherTarget && sMotherTarget !== "0" && nMotherMins > 0) {
                    mPriorityMins[sMotherTarget] = (mPriorityMins[sMotherTarget] || 0) + nMotherMins;
                }
            }

            var mUsedMins = {};
            for (var i = 0; i < rows.length; i++) {
                var oChild = rows[i];
                var sChildArbpl = String(oChild.ARBPL || "").trim().toUpperCase();
                if (!sChildArbpl || !mPriorityMins.hasOwnProperty(sChildArbpl)) {
                    continue;
                }
                var nChildQty = this._toNumberSafe(oChild.MENGE);
                var nChildSpeed = this._toNumberSafe(oChild.ZTDEGSP || oChild.ZtdegSp || oChild.Ztdegsp);
                var nChildShutdown = this._toNumberSafe(oChild.ZTOT_DT);
                var nAllowedMins = mPriorityMins[sChildArbpl];
                if (sShiftDuration > 0 && sShiftDuration < nAllowedMins) {
                    nAllowedMins = sShiftDuration;
                }

                var nPrevUsed = mUsedMins[sChildArbpl] || 0;
                var nRowMins = (nChildSpeed > 0 ? (nChildQty / nChildSpeed) : 0) + nChildShutdown;
                mUsedMins[sChildArbpl] = nPrevUsed + nRowMins;
                var nTimeLeft = nAllowedMins - nPrevUsed - nChildShutdown;

                if (mUsedMins[sChildArbpl] > nAllowedMins) {
                    var nPermissibleQty = nChildSpeed > 0 ? Math.max(nTimeLeft, 0) * nChildSpeed : 0;
                    MessageBox.error(
                        "Production time + shutdown for " + oChild.ARBPL + " (" + mUsedMins[sChildArbpl].toFixed(1) +
                        " mins) exceeds the allowed Priority of Other Line time (" + nAllowedMins + " mins)." +
                        " Time left: " + Math.max(nTimeLeft, 0).toFixed(1) + " mins, permissible quantity: " +
                        nPermissibleQty.toFixed(3) + " (Row " + (i + 1) + ")"
                    );
                    return;
                }
            }

            if (this.getView().getModel("configModel").getProperty("/hasExpiredRows") && !this._isSuperAdminMode()) {
                MessageBox.error(this.getText ? this.getText("entryWindowClosedError") : "4 hours exceeded. Please contact admin.");
                return;
            }

            var nAllowedQty = this._toNumberSafe(inputModel ? inputModel.getProperty("/orderMengeLimit") : 0);
            var nTotalQty = this._getTotalRowQuantity();
            if (nAllowedQty > 0 && nTotalQty > nAllowedQty) {
                MessageBox.error(this.getText("quantityExceededError", [nTotalQty.toFixed(3), nAllowedQty.toFixed(3)]));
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
            var oModel = this._getODataModel();

            // 1. Prepare data 
            var aItems = this._buildSubmissionRows();

            if (aItems.length === 0) {
                MessageBox.warning("No data to submit.");
                return;
            }

            // Use a single OData batch request but separate change sets per row
            var sBatchGroup = "submitAllGroup";
            try {
                oModel.setUseBatch(true);
            } catch (e) {
                // ignore if model doesn't support setUseBatch
            }

            // Queue create requests in separate change sets to prevent ABAP deep-insert conflicts
            aItems.forEach(function (oPayload, index) {
                oModel.create("/OrderheaderSet", oPayload, {
                    groupId: sBatchGroup,
                    changeSetId: "rowChangeSet" + index
                });
            });

            sap.ui.core.BusyIndicator.show(0);

            // Submit the batch — backend will receive a single batch request
            oModel.submitChanges({
                groupId: sBatchGroup,
                success: function (oData) {
                    sap.ui.core.BusyIndicator.hide();

                    // Inspect batch response for hidden backend errors
                    var bHasError = false;
                    var sErrorMessage = "Submission failed.";
                    if (oData && oData.__batchResponses) {
                        oData.__batchResponses.forEach(function (oResponse) {
                            if (oResponse.response && oResponse.response.statusCode >= 400) {
                                bHasError = true;
                                try {
                                    var oErrorBody = JSON.parse(oResponse.response.body);
                                    if (oErrorBody.error && oErrorBody.error.message && oErrorBody.error.message.value) {
                                        sErrorMessage = oErrorBody.error.message.value;
                                    }
                                } catch (e) { }
                            }
                        });
                    }

                    if (bHasError) {
                        MessageBox.error(sErrorMessage, { title: "Error" });
                    } else {
                        console.log("SUBMIT SUCCESS: Starting refresh sequence...");
                        MessageBox.success(this.getText("submitSuccess"), { title: "Submitted" });

                        // Clear cache to force refresh on next F4 search
                        this._orderSetCache = [];

                        // Small delay ensures MessageBox is shown and model is ready for new requests
                        setTimeout(function () {
                            console.log("DEBUG: Disabling batch and calling refresh...");
                            oModel.setUseBatch(false);
                            this._loadDisplayDataForCurrentInput(false);
                        }.bind(this), 500);
                    }
                }.bind(this),
                error: function (oError) {
                    sap.ui.core.BusyIndicator.hide();
                    var sMsg = "Submission failed.";
                    try {
                        // oError may contain nested responses; attempt to extract message
                        if (oError && oError.response) {
                            var oResp = JSON.parse(oError.response);
                            if (oResp?.error?.message?.value) { sMsg = oResp.error.message.value; }
                        }
                    } catch (e) { }
                    MessageBox.error(sMsg, { title: "Error" });
                    console.error("FINAL SUBMIT BATCH ERROR:", oError);
                }.bind(this)
            });
        },

        /**
         * Save data to backend (Draft/Save)
         */
        _saveToDatabase: function () {
            // Re-use the same deep structure logic for Save
            this._performFinalSubmit();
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
                        this._loadCustomColumns();
                        this._setInitialData();
                        this._syncDynamicColumns();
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

//Working
