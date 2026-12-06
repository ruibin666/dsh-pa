window.__ModuleLoader__.load({
  id: '@personal-agent/desktop-ui',
  factory(require) {
    const { createElement: h, useEffect, useState, useRef, useCallback, createContext, useContext } = require('react');
    const { MarkdownText, IconPlusOutlineMedium, MenuSurface, ReferenceIconRegular, PermissionIconWorkspaceWriteRegular, IconDataOutlineRegular, IconCodeOutlineRegular, IconChevronRightOutlineRegular, IconClockOutlineRegular, IconPauseOutlineRegular, IconPlayOutlineRegular, IconSettingsOutlineRegular, IconChevronLeftOutlineRegular, IconCheckOutlineRegular } = require('@deepseek-ai/dsh-client-ui-primitives');
    // BEGIN VENDORED DSH COMPOSER
    const nativeControls = (() => { const module = { exports: {} };
const React = require("react");
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// plugins/pa-desktop-ui/vendor/dsh-composer/entry.ts
var entry_exports = {};
__export(entry_exports, {
  ComposerAttachments: () => ComposerAttachments,
  MessageFile: () => MessageFile,
  MessageImage: () => MessageImage,
  ModelSelect: () => ModelSelect,
  PermissionSelect: () => PermissionSelect,
  messageImageLabels: () => messageImageLabels,
  modelZh: () => zh,
  permissionZh: () => accessZh
});
module.exports = __toCommonJS(entry_exports);

// plugins/pa-desktop-ui/vendor/dsh-composer/model/ModelSelect.tsx
var import_dsh_client_ui_primitives = require("@deepseek-ai/dsh-client-ui-primitives");
var import_react = require("react");
var import_react_dom = require("react-dom");

// inline:clsx
var clsx_default = (...values) => values.filter(Boolean).join(" ");

// plugins/pa-desktop-ui/vendor/dsh-composer/model/ModelSelect.tsx
var import_dsh_client_ui_primitives2 = require("@deepseek-ai/dsh-client-ui-primitives");

// plugins/pa-desktop-ui/vendor/dsh-composer/model/ModelSelect.module.css
var paNative_ModelSelect_default = {
  root: "paNative_ModelSelect_root",
  trigger: "paNative_ModelSelect_trigger",
  triggerLabel: "paNative_ModelSelect_triggerLabel",
  triggerEffort: "paNative_ModelSelect_triggerEffort",
  triggerIcon: "paNative_ModelSelect_triggerIcon",
  chevron: "paNative_ModelSelect_chevron",
  chevronOpen: "paNative_ModelSelect_chevronOpen",
  menu: "paNative_ModelSelect_menu",
  status: "paNative_ModelSelect_status",
  empty: "paNative_ModelSelect_empty",
  error: "paNative_ModelSelect_error",
  warning: "paNative_ModelSelect_warning",
  retry: "paNative_ModelSelect_retry",
  searchRow: "paNative_ModelSelect_searchRow",
  search: "paNative_ModelSelect_search",
  searchWithQuery: "paNative_ModelSelect_searchWithQuery",
  searchClear: "paNative_ModelSelect_searchClear",
  groups: "paNative_ModelSelect_groups",
  option: "paNative_ModelSelect_option",
  optionActive: "paNative_ModelSelect_optionActive",
  modelOption: "paNative_ModelSelect_modelOption",
  selected: "paNative_ModelSelect_selected",
  optionCopy: "paNative_ModelSelect_optionCopy",
  modelName: "paNative_ModelSelect_modelName",
  badgedName: "paNative_ModelSelect_badgedName",
  badgedNameText: "paNative_ModelSelect_badgedNameText",
  badge: "paNative_ModelSelect_badge",
  check: "paNative_ModelSelect_check",
  cell: "paNative_ModelSelect_cell",
  cellLabel: "paNative_ModelSelect_cellLabel",
  cellValue: "paNative_ModelSelect_cellValue",
  cellChevron: "paNative_ModelSelect_cellChevron"
};

// plugins/pa-desktop-ui/vendor/dsh-composer/model/provider-order.ts
function orderModelProviders(groups) {
  return groups.toSorted((left, right) => (left.id === "deepseek-account" ? 0 : left.id === "deepseek-official" ? 1 : 2) - (right.id === "deepseek-account" ? 0 : right.id === "deepseek-official" ? 1 : 2));
}

// plugins/pa-desktop-ui/vendor/dsh-composer/model/ModelSelect.tsx
function ModelSelect({ locked, openSignal, available, directory, load, select, resolveText, t, renderSlot }) {
  const state = (0, import_react.useSyncExternalStore)(
    (fn) => directory.subscribe(fn),
    () => directory.getSnapshot()
  );
  const [open, setOpen] = (0, import_react.useState)(false);
  (0, import_react.useEffect)(() => {
    if ((openSignal ?? 0) > 0) setOpen(true);
  }, [openSignal]);
  const [pane, setPane] = (0, import_react.useState)("root");
  const [query, setQuery] = (0, import_react.useState)("");
  const [highlightedIndex, setHighlightedIndex] = (0, import_react.useState)(null);
  const [selectionFocus, setSelectionFocus] = (0, import_react.useState)(false);
  const lastActionRef = (0, import_react.useRef)("load");
  const [toast, setToast] = (0, import_react.useState)(null);
  const toastSeq = (0, import_react.useRef)(0);
  const rootRef = (0, import_react.useRef)(null);
  const triggerRef = (0, import_react.useRef)(null);
  const searchRef = (0, import_react.useRef)(null);
  const menuRef = (0, import_react.useRef)(null);
  const groupsRef = (0, import_react.useRef)(null);
  const itemRefs = (0, import_react.useRef)([]);
  const id = (0, import_react.useId)();
  const anchorStyle = {
    "--dsh-model-anchor": `--dsh-model-${id.replaceAll(":", "")}`
  };
  const accountProviderName = t("provider.account");
  const groups = (0, import_react.useMemo)(() => orderModelProviders(state.groups).map((group) => ({
    ...group,
    provider: {
      id: group.id,
      name: group.id === "deepseek-account" ? accountProviderName : group.name
    }
  })), [state.groups, accountProviderName]);
  const choices = (0, import_react.useMemo)(() => groups.flatMap((group) => group.models.map((model) => ({
    group,
    model,
    selection: {
      provider: group.id,
      model: model.id,
      ...model.reasoning?.defaultEffort === void 0 ? {} : { reasoningEffort: model.reasoning.defaultEffort }
    }
  }))), [groups]);
  const showSearch = choices.length > 4;
  const filteredGroups = (0, import_react.useMemo)(() => groups.map((group) => ({
    ...group,
    models: (0, import_dsh_client_ui_primitives2.rankByName)(group.models, showSearch ? query.trim() : "")
  })).filter((group) => group.models.length > 0), [groups, query, showSearch]);
  const visibleModels = (0, import_react.useMemo)(() => filteredGroups.flatMap((group) => group.models.map((model) => ({
    provider: group.id,
    model: model.id
  }))), [filteredGroups]);
  const currentVisibleIndex = visibleModels.findIndex((model) => model.provider === state.current?.provider && model.model === state.current.model);
  const activeModelIndex = Math.min(highlightedIndex ?? Math.max(0, currentVisibleIndex), visibleModels.length - 1);
  const selectedIndex = state.current === null ? -1 : choices.findIndex((c) => c.selection.provider === state.current?.provider && c.selection.model === state.current.model);
  const currentChoice = choices[selectedIndex];
  const reasoning = currentChoice?.model.reasoning;
  const effectiveEffort = state.current?.reasoningEffort ?? reasoning?.defaultEffort;
  const effortLabel = currentChoice === void 0 ? void 0 : reasoning === void 0 ? state.retainedEffort : effectiveEffort === void 0 ? t("effort.providerDefault") : reasoning.efforts.find((level) => level.id === effectiveEffort)?.name ?? effectiveEffort;
  const effortChoices = (0, import_react.useMemo)(() => reasoning === void 0 ? [] : [
    ...reasoning.defaultEffort === void 0 ? [{ key: "provider-default", effort: void 0, label: t("effort.providerDefault") }] : [],
    ...reasoning.efforts.map((effort) => ({
      key: `effort:${effort.id}`,
      effort: effort.id,
      label: effort.name
    }))
  ], [reasoning, t]);
  const { pending } = state;
  const busy = pending !== null;
  const reload = () => {
    lastActionRef.current = "load";
    load();
  };
  (0, import_react.useEffect)(() => {
    if (!open) return;
    const closeOutside = (event) => {
      if (rootRef.current?.contains(event.target) === true) return;
      if (menuRef.current?.contains(event.target) === true) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", closeOutside);
    return () => {
      document.removeEventListener("mousedown", closeOutside);
    };
  }, [open]);
  (0, import_react.useLayoutEffect)(() => {
    if (!showSearch) {
      setQuery("");
      setHighlightedIndex(null);
    }
  }, [showSearch]);
  const paneFocus = (0, import_react.useRef)(null);
  const previousShowSearch = (0, import_react.useRef)(showSearch);
  (0, import_react.useEffect)(() => {
    const changedSearchMode = previousShowSearch.current !== showSearch;
    previousShowSearch.current = showSearch;
    const intent = paneFocus.current ?? (changedSearchMode && pane === "model" ? "drill" : null);
    paneFocus.current = null;
    if (!open || intent === null) return;
    if (intent === "drill") {
      if (pane === "model" && showSearch && !(0, import_dsh_client_ui_primitives2.isMobileDevice)()) {
        searchRef.current?.focus();
        return;
      }
      const checked = menuRef.current?.querySelector('[role="menuitemradio"][aria-checked="true"]:not([disabled])');
      const target = checked ?? itemRefs.current.find((item) => item !== null && !item.disabled);
      (target ?? triggerRef.current)?.focus();
      return;
    }
    const cell = itemRefs.current[intent === "effort" ? 1 : 0];
    (cell !== null && cell !== void 0 && !cell.disabled ? cell : triggerRef.current)?.focus();
  }, [open, pane, showSearch]);
  (0, import_react.useEffect)(() => {
    const viewport = groupsRef.current;
    if (viewport === null) return;
    return (0, import_dsh_client_ui_primitives.observeStickyMenuGroups)(viewport);
  }, [available, open, pane, filteredGroups]);
  (0, import_react.useLayoutEffect)(() => {
    if (open && pane === "model" && activeModelIndex >= 0) {
      itemRefs.current[activeModelIndex]?.scrollIntoView({ block: "nearest" });
    }
  }, [open, pane, activeModelIndex, visibleModels]);
  if (!available) return null;
  const show = () => {
    setSelectionFocus(false);
    triggerRef.current?.focus();
    setQuery("");
    setHighlightedIndex(null);
    if (currentChoice === void 0) paneFocus.current = "drill";
    setPane(currentChoice === void 0 ? "model" : "root");
    setOpen(true);
    reload();
  };
  const changeQuery = (next) => {
    setQuery(next);
    setHighlightedIndex(0);
  };
  const close = (restoreFocus = false) => {
    setOpen(false);
    setPane("root");
    if (restoreFocus) queueMicrotask(() => {
      triggerRef.current?.focus();
    });
  };
  const closeAfterSelection = () => {
    setSelectionFocus(true);
    close(true);
  };
  const drill = (next) => {
    setQuery("");
    setHighlightedIndex(null);
    paneFocus.current = "drill";
    setPane(next);
  };
  const back = (from) => {
    paneFocus.current = from;
    setPane("root");
  };
  const moveFocus = (offset) => {
    const items = Array.from(menuRef.current?.querySelectorAll(
      'button[role="menuitem"]:not([disabled]), button[role="menuitemradio"]:not([disabled]), button[role="switch"]:not([disabled])'
    ) ?? []);
    if (items.length === 0) return;
    const active = items.findIndex((item) => item === document.activeElement);
    const next = active === -1 ? offset > 0 ? 0 : items.length - 1 : (active + offset + items.length) % items.length;
    items[next]?.focus();
  };
  const onRootKeyDown = (event) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape" && open) {
      event.preventDefault();
      if (pane !== "root" && currentChoice !== void 0) back(pane);
      else close(true);
      return;
    }
    if (!open) return;
    if (pane === "model" && showSearch && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
      event.preventDefault();
      if (!busy && visibleModels.length > 0) {
        const direction = event.key === "ArrowDown" ? 1 : -1;
        setHighlightedIndex((activeModelIndex + direction + visibleModels.length) % visibleModels.length);
        searchRef.current?.focus();
      }
      return;
    }
    if (pane === "model" && showSearch && event.target instanceof HTMLInputElement && (event.key === "Enter" || event.key === "Tab" && !event.shiftKey)) {
      if (event.key === "Tab" && visibleModels.length === 0) return;
      event.preventDefault();
      const highlighted = visibleModels[activeModelIndex];
      if (!busy && highlighted !== void 0) choose(highlighted);
      return;
    }
    if (event.key === "Tab") {
      if (event.shiftKey) {
        event.preventDefault();
        if (pane !== "root" && currentChoice !== void 0) back(pane);
        else close(true);
        return;
      }
      const focused = document.activeElement;
      const rows = Array.from(menuRef.current?.querySelectorAll(
        'button[role="menuitem"]:not([disabled]), button[role="menuitemradio"]:not([disabled]), button[role="switch"]:not([disabled])'
      ) ?? []);
      if (focused instanceof HTMLButtonElement && rows.includes(focused)) {
        event.preventDefault();
        focused.click();
        return;
      }
      if (focused !== triggerRef.current) return;
      event.preventDefault();
      if (pane === "model" && showSearch) {
        setHighlightedIndex(null);
        searchRef.current?.focus();
        return;
      }
      const checked = menuRef.current?.querySelector('[role="menuitemradio"][aria-checked="true"]:not([disabled])');
      (checked ?? rows.find((item) => !item.disabled))?.focus();
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      moveFocus(event.key === "ArrowDown" ? 1 : -1);
    }
  };
  const onBlur = (event) => {
    if (event.relatedTarget instanceof Node && (rootRef.current?.contains(event.relatedTarget) === true || menuRef.current?.contains(event.relatedTarget) === true)) return;
    close();
  };
  const settleSelection = (result) => {
    if (result === void 0) return;
    if (result.ok) {
      if (rootRef.current !== null) closeAfterSelection();
      return;
    }
    const { error } = result;
    toastSeq.current += 1;
    setToast({
      seq: toastSeq.current,
      text: error.code === "session/writer-held" ? t("error.sessionInUse") : t("error.action", { message: `${error.code}: ${error.message}` })
    });
  };
  const submit = (selection) => {
    lastActionRef.current = "select";
    setSelectionFocus(true);
    triggerRef.current?.focus();
    void select(selection).then(settleSelection);
  };
  const choose = (selection) => {
    if (state.current?.provider === selection.provider && state.current.model === selection.model) {
      closeAfterSelection();
      return;
    }
    submit(selection);
  };
  const chooseEffort = (effort) => {
    if (state.current === null) return;
    if (effectiveEffort === effort) {
      closeAfterSelection();
      return;
    }
    const selection = {
      provider: state.current.provider,
      model: state.current.model,
      ...effort === void 0 ? {} : { reasoningEffort: effort }
    };
    submit(selection);
  };
  const waiting = currentChoice === void 0 && state.status === "loading";
  const modelLabel = waiting ? t("trigger.loading") : currentChoice?.model.name ?? t("trigger.fallback");
  const triggerLabel = effortLabel === void 0 ? modelLabel : `${modelLabel} \xB7 ${effortLabel}`;
  const triggerAria = waiting ? t("trigger.loading") : currentChoice === void 0 ? t("trigger.selectAria") : effortLabel === void 0 ? t("trigger.aria", { model: modelLabel }) : t("trigger.ariaEffort", { model: modelLabel, effort: effortLabel });
  const renderModelLabel = (provider, model, placement, selected) => /* @__PURE__ */ React.createElement("span", { "data-provider-id": provider.id, "data-model-id": model.id }, renderSlot("conversation.input.model.label", {
    provider,
    model,
    placement,
    selected
  }, {
    fallback: model.badge === void 0 ? model.name : /* @__PURE__ */ React.createElement("span", { className: paNative_ModelSelect_default.badgedName }, placement === "trigger" ? /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement(import_dsh_client_ui_primitives2.Tag, { className: paNative_ModelSelect_default.badge, tone: model.badge.tone }, resolveText(model.badge.text)), " ") : null, /* @__PURE__ */ React.createElement("span", { className: paNative_ModelSelect_default.badgedNameText }, model.name), placement === "trigger" ? null : /* @__PURE__ */ React.createElement(React.Fragment, null, " ", /* @__PURE__ */ React.createElement(import_dsh_client_ui_primitives2.Tag, { className: paNative_ModelSelect_default.badge, tone: model.badge.tone }, resolveText(model.badge.text))))
  }));
  let itemIndex = 0;
  let modelIndex = 0;
  const itemRef = () => {
    const at = itemIndex++;
    return (node) => {
      itemRefs.current[at] = node;
    };
  };
  return /* @__PURE__ */ React.createElement(
    "div",
    {
      ref: rootRef,
      className: paNative_ModelSelect_default.root,
      onKeyDown: onRootKeyDown,
      onBlur,
      onMouseDown: (event) => {
        if (event.target instanceof Element && event.target.closest("button") !== null) event.preventDefault();
      }
    },
    /* @__PURE__ */ React.createElement(
      "button",
      {
        ref: triggerRef,
        type: "button",
        className: paNative_ModelSelect_default.trigger,
        style: anchorStyle,
        "aria-label": triggerAria,
        "aria-haspopup": "menu",
        "aria-expanded": open,
        "aria-controls": open ? `${id}-menu` : void 0,
        title: triggerLabel,
        "aria-busy": busy,
        "data-selection-focus": selectionFocus ? "" : void 0,
        onBlur: () => {
          setSelectionFocus(false);
        },
        disabled: locked,
        onClick: () => {
          if (open) {
            close(true);
          } else {
            show();
          }
        }
      },
      /* @__PURE__ */ React.createElement(import_dsh_client_ui_primitives2.IconDataOutlineRegular, { className: paNative_ModelSelect_default.triggerIcon, size: 16 }),
      /* @__PURE__ */ React.createElement("span", { className: paNative_ModelSelect_default.triggerLabel }, currentChoice === void 0 ? modelLabel : renderModelLabel(currentChoice.group.provider, currentChoice.model, "trigger", true)),
      effortLabel !== void 0 && /* @__PURE__ */ React.createElement("span", { className: paNative_ModelSelect_default.triggerEffort }, effortLabel),
      busy ? /* @__PURE__ */ React.createElement(import_dsh_client_ui_primitives2.StateDot, { state: "ongoing" }) : /* @__PURE__ */ React.createElement(import_dsh_client_ui_primitives2.IconChevronDownOutlineRegular, { className: clsx_default(paNative_ModelSelect_default.chevron, open && paNative_ModelSelect_default.chevronOpen) })
    ),
    open && (0, import_react_dom.createPortal)(
      /* @__PURE__ */ React.createElement(
        import_dsh_client_ui_primitives.MenuSurface,
        {
          ref: menuRef,
          id: `${id}-menu`,
          className: paNative_ModelSelect_default.menu,
          style: anchorStyle,
          role: pane === "model" ? "group" : "menu",
          "aria-label": t("menu.aria"),
          "aria-busy": state.status === "loading" || busy
        },
        pane === "root" && /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("button", { ref: itemRef(), type: "button", role: "menuitem", className: paNative_ModelSelect_default.cell, onClick: () => {
          drill("model");
        } }, /* @__PURE__ */ React.createElement("span", { className: paNative_ModelSelect_default.cellLabel }, t("menu.model")), /* @__PURE__ */ React.createElement("span", { className: paNative_ModelSelect_default.cellValue }, currentChoice === void 0 ? modelLabel : renderModelLabel(currentChoice.group.provider, currentChoice.model, "menu", true)), /* @__PURE__ */ React.createElement(import_dsh_client_ui_primitives2.IconChevronRightOutlineRegular, { className: paNative_ModelSelect_default.cellChevron })), reasoning !== void 0 && /* @__PURE__ */ React.createElement("button", { ref: itemRef(), type: "button", role: "menuitem", className: paNative_ModelSelect_default.cell, onClick: () => {
          drill("effort");
        } }, /* @__PURE__ */ React.createElement("span", { className: paNative_ModelSelect_default.cellLabel }, t("menu.effort")), /* @__PURE__ */ React.createElement("span", { className: paNative_ModelSelect_default.cellValue }, effortLabel), /* @__PURE__ */ React.createElement(import_dsh_client_ui_primitives2.IconChevronRightOutlineRegular, { className: paNative_ModelSelect_default.cellChevron })), renderSlot("conversation.input.model.options", {
          locked: locked || busy,
          dismiss: () => {
            close();
            triggerRef.current?.focus();
          },
          reportFailure: (message) => {
            setToast({ seq: ++toastSeq.current, text: message });
          }
        })),
        pane === "model" && /* @__PURE__ */ React.createElement(React.Fragment, null, showSearch && /* @__PURE__ */ React.createElement("div", { className: paNative_ModelSelect_default.searchRow }, /* @__PURE__ */ React.createElement(
          import_dsh_client_ui_primitives2.Input,
          {
            ref: searchRef,
            className: clsx_default(paNative_ModelSelect_default.search, query !== "" && paNative_ModelSelect_default.searchWithQuery),
            type: "text",
            role: "searchbox",
            "aria-label": t("search.placeholder"),
            "aria-controls": `${id}-models`,
            "aria-activedescendant": activeModelIndex < 0 ? void 0 : `${id}-model-${activeModelIndex}`,
            placeholder: t("search.placeholder"),
            value: query,
            readOnly: busy,
            onChange: (event) => {
              changeQuery(event.target.value);
            }
          }
        ), query !== "" && /* @__PURE__ */ React.createElement(
          "button",
          {
            type: "button",
            className: paNative_ModelSelect_default.searchClear,
            "aria-label": t("search.clear"),
            disabled: busy,
            onClick: () => {
              changeQuery("");
              searchRef.current?.focus();
            }
          },
          /* @__PURE__ */ React.createElement(import_dsh_client_ui_primitives2.IconCloseFillRegular, null)
        )), state.status === "loading" && /* @__PURE__ */ React.createElement("div", { className: paNative_ModelSelect_default.status }, t("status.loading")), state.error !== null && lastActionRef.current === "load" && /* @__PURE__ */ React.createElement("div", { className: paNative_ModelSelect_default.error }, /* @__PURE__ */ React.createElement("span", null, t("error.action", { message: state.error })), /* @__PURE__ */ React.createElement("button", { type: "button", className: paNative_ModelSelect_default.retry, onClick: reload }, t("retry"))), state.failures.map((failure) => /* @__PURE__ */ React.createElement("div", { className: paNative_ModelSelect_default.warning, key: failure.id }, /* @__PURE__ */ React.createElement("span", null, t("warning.groupLoad", { name: failure.id === "deepseek-account" ? t("provider.account") : failure.name, message: failure.message })), /* @__PURE__ */ React.createElement("button", { type: "button", className: paNative_ModelSelect_default.retry, onClick: reload }, t("retry")))), /* @__PURE__ */ React.createElement(
          "div",
          {
            ref: groupsRef,
            id: `${id}-models`,
            className: clsx_default(paNative_ModelSelect_default.groups, "scrollable"),
            role: "menu",
            "aria-label": t("menu.model"),
            hidden: filteredGroups.length === 0
          },
          filteredGroups.map((group) => {
            return /* @__PURE__ */ React.createElement(import_dsh_client_ui_primitives.MenuGroup, { key: group.id, label: group.provider.name }, group.models.map((model) => {
              const index = modelIndex++;
              const selected = state.current?.provider === group.id && state.current.model === model.id;
              return /* @__PURE__ */ React.createElement(
                "button",
                {
                  ref: itemRef(),
                  type: "button",
                  role: "menuitemradio",
                  "aria-checked": selected,
                  id: `${id}-model-${index}`,
                  tabIndex: showSearch ? -1 : 0,
                  onFocus: () => {
                    setHighlightedIndex(index);
                  },
                  "data-highlighted": index === activeModelIndex ? "" : void 0,
                  className: clsx_default(
                    paNative_ModelSelect_default.option,
                    paNative_ModelSelect_default.modelOption,
                    selected && paNative_ModelSelect_default.selected,
                    index === activeModelIndex && paNative_ModelSelect_default.optionActive
                  ),
                  onMouseMove: busy || index === activeModelIndex ? void 0 : () => {
                    if (showSearch) setHighlightedIndex(index);
                    else itemRefs.current[index]?.focus();
                  },
                  key: model.id,
                  title: model.name,
                  disabled: busy,
                  onClick: () => {
                    choose({ provider: group.id, model: model.id });
                  }
                },
                /* @__PURE__ */ React.createElement("span", { className: paNative_ModelSelect_default.optionCopy }, /* @__PURE__ */ React.createElement("span", { className: paNative_ModelSelect_default.modelName }, renderModelLabel(group.provider, model, "option", selected))),
                /* @__PURE__ */ React.createElement("span", { className: paNative_ModelSelect_default.check }, pending?.provider === group.id && pending.model === model.id ? /* @__PURE__ */ React.createElement(import_dsh_client_ui_primitives2.StateDot, { state: "ongoing" }) : selected ? /* @__PURE__ */ React.createElement(import_dsh_client_ui_primitives2.IconCheckOutlineRegular, null) : null)
              );
            }));
          })
        ), state.status === "ready" && filteredGroups.length === 0 && /* @__PURE__ */ React.createElement("div", { className: paNative_ModelSelect_default.empty, role: "status" }, t(choices.length === 0 ? "empty.models" : "search.empty"))),
        pane === "effort" && /* @__PURE__ */ React.createElement(React.Fragment, null, state.error !== null && lastActionRef.current === "load" && /* @__PURE__ */ React.createElement("div", { className: paNative_ModelSelect_default.error }, /* @__PURE__ */ React.createElement("span", null, t("error.action", { message: state.error })), /* @__PURE__ */ React.createElement("button", { type: "button", className: paNative_ModelSelect_default.retry, onClick: reload }, t("action.reload"))), /* @__PURE__ */ React.createElement("div", { className: clsx_default(paNative_ModelSelect_default.groups, "scrollable") }, effortChoices.length === 0 ? /* @__PURE__ */ React.createElement("div", { className: paNative_ModelSelect_default.empty }, t("empty.efforts")) : effortChoices.map((level) => /* @__PURE__ */ React.createElement(
          "button",
          {
            ref: itemRef(),
            type: "button",
            role: "menuitemradio",
            "aria-checked": effectiveEffort === level.effort,
            className: clsx_default(paNative_ModelSelect_default.option, effectiveEffort === level.effort && paNative_ModelSelect_default.selected),
            key: level.key,
            disabled: busy,
            onClick: () => {
              chooseEffort(level.effort);
            }
          },
          /* @__PURE__ */ React.createElement("span", { className: paNative_ModelSelect_default.optionCopy }, /* @__PURE__ */ React.createElement("span", { className: paNative_ModelSelect_default.modelName }, level.label)),
          /* @__PURE__ */ React.createElement("span", { className: paNative_ModelSelect_default.check }, pending !== null && pending.provider === state.current?.provider && pending.model === state.current.model && pending.reasoningEffort === level.effort ? /* @__PURE__ */ React.createElement(import_dsh_client_ui_primitives2.StateDot, { state: "ongoing" }) : effectiveEffort === level.effort ? /* @__PURE__ */ React.createElement(import_dsh_client_ui_primitives2.IconCheckOutlineRegular, null) : null)
        ))))
      ),
      document.body
    ),
    toast !== null && /* @__PURE__ */ React.createElement(
      import_dsh_client_ui_primitives2.Toast,
      {
        key: toast.seq,
        text: toast.text,
        icon: /* @__PURE__ */ React.createElement(import_dsh_client_ui_primitives2.IconWarningOutlineRegular, null),
        anchor: rootRef.current?.closest("[data-composer-card]") ?? null,
        onDone: () => {
          setToast(null);
        }
      }
    )
  );
}

// plugins/pa-desktop-ui/vendor/dsh-composer/permission/PermissionSelect.tsx
var import_react2 = require("react");
var import_dsh_client_ui_primitives3 = require("@deepseek-ai/dsh-client-ui-primitives");

// plugins/pa-desktop-ui/vendor/dsh-composer/permission/locales.ts
var en = {
  "title": "Permission",
  "description": "Choose the default permission mode for new sessions",
  "loading": "Loading",
  "unavailable": "Unavailable",
  "preset.readOnly": "Read Only",
  "preset.workspaceWrite": "Workspace Write",
  "preset.fullAccess": "Full access",
  "confirm.title": "Enable Full access?",
  "confirm.description": "Full access lets new sessions reduce confirmation steps and perform more actions directly, including sensitive operations, file changes, or external commands. Only use it when you trust subsequent tasks.",
  "confirm.acknowledge": "I understand the risks and want to continue",
  "confirm.cancel": "Cancel",
  "confirm.enable": "Enable Full access"
};
var accessZh = {
  "mode": "\u8BBF\u95EE\u6A21\u5F0F\uFF0C\u5F53\u524D\uFF1A{name}",
  "close": "\u5173\u95ED",
  "preset.readOnly": "\u4EC5\u53EF\u67E5\u770B",
  "preset.workspaceWrite": "\u5DE5\u4F5C\u533A\u5185\u4FEE\u6539",
  "preset.fullAccess": "\u5B8C\u5168\u6743\u9650",
  "confirm.title": "\u786E\u8BA4\u542F\u7528\u5B8C\u5168\u6743\u9650\uFF1F",
  "confirm.description": "\u542F\u7528\u5B8C\u5168\u6743\u9650\u540E\uFF0C\u667A\u80FD\u4F53\u5C06\u51CF\u5C11\u786E\u8BA4\u6B65\u9AA4\uFF0C\u5E76\u4E14\u53EF\u4EE5\u76F4\u63A5\u6267\u884C\u66F4\u591A\u64CD\u4F5C\uFF0C\u5305\u62EC\u654F\u611F\u64CD\u4F5C\u3001\u6587\u4EF6\u4FEE\u6539\u6216\u5916\u90E8\u547D\u4EE4\u3002\u4EC5\u5EFA\u8BAE\u5728\u4F60\u4FE1\u4EFB\u5F53\u524D\u4EFB\u52A1\u65F6\u4F7F\u7528\u3002",
  "confirm.acknowledge": "\u6211\u5DF2\u4E86\u89E3\u98CE\u9669\uFF0C\u5E76\u613F\u610F\u7EE7\u7EED",
  "confirm.cancel": "\u53D6\u6D88",
  "confirm.enable": "\u542F\u7528\u5B8C\u5168\u6743\u9650",
  "auto.label": "\u81EA\u52A8\u5BA1\u67E5",
  "auto.badge": "EXP",
  "auto.description": "\u65E0\u6C99\u7BB1\u8FD0\u884C\uFF1B\u6BCF\u6B21\u539F\u751F\u5DE5\u5177\u8C03\u7528\u548C PTC \u5185\u5C42\u8C03\u7528\u524D\u7531\u540C\u4E00\u6A21\u578B\u8FDB\u884C\u5B9E\u9A8C\u6027\u5BA1\u67E5\u3002",
  "auto.confirm.title": "\u786E\u8BA4\u542F\u7528\u81EA\u52A8\u5BA1\u67E5\uFF08\u5B9E\u9A8C\uFF09\uFF1F",
  "auto.confirm.description": "\u81EA\u52A8\u5BA1\u67E5\u4E0D\u4F7F\u7528\u6C99\u7BB1\u3002\u6BCF\u6B21\u539F\u751F\u5DE5\u5177\u8C03\u7528\u548C PTC \u5185\u5C42\u8C03\u7528\u524D\uFF0C\u90FD\u4F1A\u7531\u4E0E\u5F53\u524D agent \u76F8\u540C\u7684\u6A21\u578B\u8FDB\u884C\u5BA1\u67E5\uFF1B\u5BA1\u67E5\u62D2\u7EDD\u7684\u8C03\u7528\u7531\u4F60\u6279\u51C6\u6216\u62D2\u7EDD\u3002\u6B64\u529F\u80FD\u4ECD\u5C5E\u5B9E\u9A8C\u6027\uFF0C\u53EF\u80FD\u8BEF\u653E\u884C\u6216\u8BEF\u62D2\u7EDD\uFF0C\u5E76\u4F1A\u6D88\u8017\u989D\u5916 token\u3002",
  "auto.confirm.acknowledge": "\u6211\u5DF2\u4E86\u89E3\u8FD9\u4E9B\u98CE\u9669\uFF0C\u5E76\u613F\u610F\u7EE7\u7EED",
  "auto.confirm.enable": "\u542F\u7528\u81EA\u52A8\u5BA1\u67E5"
};

// plugins/pa-desktop-ui/vendor/dsh-composer/permission/presentation.ts
var FULL_ACCESS_PRESET = "danger-full-access";
var AUTO_REVIEW_PRESET = "auto";
var PRESET_LABEL_KEYS = /* @__PURE__ */ new Map([
  ["read-only", "preset.readOnly"],
  ["workspace-write", "preset.workspaceWrite"],
  [FULL_ACCESS_PRESET, "preset.fullAccess"]
]);
var DEFAULT_PRESET_LABELS = {
  "preset.readOnly": en["preset.readOnly"],
  "preset.workspaceWrite": en["preset.workspaceWrite"],
  "preset.fullAccess": en["preset.fullAccess"]
};
function displayPresetName(name) {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name)) return name;
  return name.split("-").map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(" ");
}
function displayPermissionPreset(value, name, t) {
  const key = PRESET_LABEL_KEYS.get(value);
  if (key !== void 0 && (name === value || name === DEFAULT_PRESET_LABELS[key])) {
    return t?.(key) ?? DEFAULT_PRESET_LABELS[key];
  }
  return displayPresetName(name);
}

// plugins/pa-desktop-ui/vendor/dsh-composer/permission/PermissionSelect.module.css
var paNative_PermissionSelect_default = {
  trigger: "paNative_PermissionSelect_trigger",
  triggerIcon: "paNative_PermissionSelect_triggerIcon",
  triggerLabel: "paNative_PermissionSelect_triggerLabel",
  optionLabel: "paNative_PermissionSelect_optionLabel",
  optionLabelText: "paNative_PermissionSelect_optionLabelText",
  badge: "paNative_PermissionSelect_badge",
  chevron: "paNative_PermissionSelect_chevron",
  chevronOpen: "paNative_PermissionSelect_chevronOpen"
};

// plugins/pa-desktop-ui/vendor/dsh-composer/permission/PermissionSelect.tsx
var permissionGlyphs = /* @__PURE__ */ new Map([
  ["read-only", /* @__PURE__ */ React.createElement(import_dsh_client_ui_primitives3.PermissionIconReadOnlyRegular, null)],
  ["workspace-write", /* @__PURE__ */ React.createElement(import_dsh_client_ui_primitives3.PermissionIconWorkspaceWriteRegular, null)],
  [FULL_ACCESS_PRESET, /* @__PURE__ */ React.createElement(import_dsh_client_ui_primitives3.PermissionIconFullAccessRegular, null)],
  [AUTO_REVIEW_PRESET, /* @__PURE__ */ React.createElement(import_dsh_client_ui_primitives3.PermissionIconAutoReviewRegular, null)]
]);
function permissionGlyph(value) {
  return permissionGlyphs.get(value);
}
function permissionLabel(value, name, t) {
  if (value === AUTO_REVIEW_PRESET) return t("auto.label");
  return displayPermissionPreset(value, name, (key) => t(key));
}
function optionBadge(value, t) {
  return value === AUTO_REVIEW_PRESET ? t("auto.badge") : void 0;
}
function optionDescription(option, t) {
  return option.value === AUTO_REVIEW_PRESET ? t("auto.description") : option.description;
}
function PermissionSelect({
  locked,
  openSignal,
  select,
  usePermissionCatalog,
  useProjection,
  t
}) {
  const selection = useProjection("permissions");
  const catalog = usePermissionCatalog((state) => state.value);
  const [pick, setPick] = (0, import_react2.useState)(null);
  const [open, setOpen] = (0, import_react2.useState)(false);
  (0, import_react2.useEffect)(() => {
    if ((openSignal ?? 0) > 0) setOpen(true);
  }, [openSignal]);
  const [confirmation, setConfirmation] = (0, import_react2.useState)(null);
  const [acknowledged, setAcknowledged] = (0, import_react2.useState)(false);
  (0, import_react2.useEffect)(() => {
    if (!locked && selection !== void 0 && catalog !== null && (confirmation === null || catalog.options.some((option) => option.value === confirmation))) return;
    setOpen(false);
    setAcknowledged(false);
    setConfirmation(null);
  }, [catalog, confirmation, locked, selection]);
  if (selection === void 0 || catalog === null) return null;
  const currentValue = pick !== null && catalog.options.some((option) => option.value === pick) ? pick : selection.currentValue;
  const current = catalog.options.find((option) => option.value === currentValue);
  const currentLabel = current === void 0 ? permissionLabel(currentValue, currentValue, t) : permissionLabel(current.value, current.name, t);
  const busy = pick !== null || confirmation !== null;
  const items = catalog.options.map((option) => {
    const icon = permissionGlyph(option.value);
    const label = permissionLabel(option.value, option.name, t);
    const badge = optionBadge(option.value, t);
    return {
      id: option.value,
      label: badge === void 0 ? label : /* @__PURE__ */ React.createElement("span", { className: paNative_PermissionSelect_default.optionLabel, "aria-label": `${label} ${badge}` }, /* @__PURE__ */ React.createElement("span", { className: paNative_PermissionSelect_default.optionLabelText }, label), /* @__PURE__ */ React.createElement("span", { className: paNative_PermissionSelect_default.badge }, badge)),
      ...icon === void 0 ? {} : { icon }
    };
  });
  const submit = (id) => {
    setPick(id);
    void select(id).catch(() => false).then(() => {
      setPick(null);
    });
  };
  const choose = (id) => {
    setOpen(false);
    if (id === selection.currentValue) return;
    if (id === FULL_ACCESS_PRESET || id === AUTO_REVIEW_PRESET) {
      setAcknowledged(false);
      setConfirmation(id);
      return;
    }
    submit(id);
  };
  const closeConfirmation = () => {
    setAcknowledged(false);
    setConfirmation(null);
  };
  const confirmSelection = (id) => {
    closeConfirmation();
    submit(id);
  };
  const confirmationTitle = confirmation === AUTO_REVIEW_PRESET ? t("auto.confirm.title") : t("confirm.title");
  const confirmationDescription = confirmation === AUTO_REVIEW_PRESET ? t("auto.confirm.description") : t("confirm.description");
  const confirmationAcknowledge = confirmation === AUTO_REVIEW_PRESET ? t("auto.confirm.acknowledge") : t("confirm.acknowledge");
  const confirmationEnable = confirmation === AUTO_REVIEW_PRESET ? t("auto.confirm.enable") : t("confirm.enable");
  return /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement(
    import_dsh_client_ui_primitives3.Menu,
    {
      open,
      items,
      selectedId: currentValue,
      onSelect: choose,
      onClose: () => {
        setOpen(false);
      },
      side: "top",
      portal: true,
      anchor: /* @__PURE__ */ React.createElement(
        "button",
        {
          type: "button",
          className: paNative_PermissionSelect_default.trigger,
          "aria-label": t("mode", { name: currentLabel }),
          title: current === void 0 ? void 0 : optionDescription(current, t),
          disabled: locked || busy,
          onClick: () => {
            setOpen(!open);
          }
        },
        permissionGlyph(currentValue) !== void 0 && /* @__PURE__ */ React.createElement("span", { className: paNative_PermissionSelect_default.triggerIcon, "aria-hidden": true }, permissionGlyph(currentValue)),
        /* @__PURE__ */ React.createElement("span", { className: paNative_PermissionSelect_default.triggerLabel }, currentLabel),
        /* @__PURE__ */ React.createElement("span", { className: clsx_default(paNative_PermissionSelect_default.chevron, open && paNative_PermissionSelect_default.chevronOpen), "aria-hidden": true }, /* @__PURE__ */ React.createElement(import_dsh_client_ui_primitives3.IconChevronDownOutlineRegular, null))
      )
    }
  ), confirmation !== null && /* @__PURE__ */ React.createElement(
    import_dsh_client_ui_primitives3.RiskConfirmation,
    {
      open: true,
      title: confirmationTitle,
      description: confirmationDescription,
      acknowledgeLabel: confirmationAcknowledge,
      cancelLabel: t("confirm.cancel"),
      closeLabel: t("close"),
      confirmLabel: confirmationEnable,
      acknowledged,
      disabled: locked,
      onAcknowledgedChange: setAcknowledged,
      onCancel: closeConfirmation,
      onConfirm: () => {
        confirmSelection(confirmation);
      }
    }
  ));
}

// plugins/pa-desktop-ui/vendor/dsh-composer/model/locales.ts
var zh = {
  "provider.account": "DeepSeek \u8D26\u53F7",
  "command.label": "\u6A21\u578B",
  "command.description": "\u9009\u62E9\u672C\u4F1A\u8BDD\u4F7F\u7528\u7684\u6A21\u578B",
  "option.loadError": "\u76EE\u5F55\u52A0\u8F7D\u5931\u8D25\uFF1A{message}",
  "trigger.fallback": "\u8BF7\u9009\u62E9\u6A21\u578B",
  "trigger.loading": "\u6B63\u5728\u52A0\u8F7D\u6A21\u578B\u2026",
  "trigger.selectAria": "\u8BF7\u9009\u62E9\u6A21\u578B",
  "trigger.aria": "\u9009\u62E9\u6A21\u578B\uFF0C\u5F53\u524D {model}",
  "trigger.ariaEffort": "\u9009\u62E9\u6A21\u578B\uFF0C\u5F53\u524D {model}\uFF0C\u63A8\u7406\u7B49\u7EA7 {effort}",
  "menu.aria": "\u6A21\u578B\u4E0E\u63A8\u7406\u7B49\u7EA7",
  "menu.model": "\u6A21\u578B",
  "menu.effort": "\u63A8\u7406\u7B49\u7EA7",
  "effort.providerDefault": "Default",
  "status.loading": "\u6B63\u5728\u5237\u65B0\u6A21\u578B\u5217\u8868\u2026",
  "error.action": "\u6A21\u578B\u64CD\u4F5C\u5931\u8D25\uFF1A{message}",
  "error.sessionInUse": "\u5F53\u524D\u4F1A\u8BDD\u5DF2\u88AB\u5360\u7528\uFF0C\u53EF\u80FD\u662F\u5176\u4ED6\u6B63\u5728\u8FD0\u884C\u7684 DSH \u5BFC\u81F4\u7684\uFF08\u5982\u5176\u4ED6 dsh web\u3001\u684C\u9762\u7AEF\uFF09\uFF0C\u8BF7\u9000\u51FA\u5176\u4ED6\u6B63\u5728\u8FD0\u884C\u7684 DSH \u540E\u91CD\u8BD5\u3002",
  "action.reload": "\u91CD\u65B0\u52A0\u8F7D",
  "warning.groupLoad": "{name} \u52A0\u8F7D\u5931\u8D25\uFF1A{message}",
  "search.placeholder": "\u641C\u7D22\u6A21\u578B\u2026",
  "search.clear": "\u6E05\u9664\u641C\u7D22",
  "search.empty": "\u6CA1\u6709\u5339\u914D\u7684\u6A21\u578B\u3002",
  "empty.models": "\u6682\u65E0\u53EF\u7528\u6A21\u578B",
  "empty.efforts": "\u5F53\u524D\u6A21\u578B\u672A\u63D0\u4F9B\u63A8\u7406\u7B49\u7EA7\u3002"
};

// plugins/pa-desktop-ui/vendor/dsh-composer/attachment/client/ComposerAttachments.tsx
var import_react4 = require("react");
var import_dsh_client_ui_primitives6 = require("@deepseek-ai/dsh-client-ui-primitives");

// plugins/pa-desktop-ui/vendor/dsh-composer/attachment/AttachmentRail.tsx
var import_react3 = require("react");
var import_dsh_client_ui_primitives4 = require("@deepseek-ai/dsh-client-ui-primitives");

// plugins/pa-desktop-ui/vendor/dsh-composer/attachment/AttachmentRail.module.css
var paNative_AttachmentRail_default = {
  root: "paNative_AttachmentRail_root",
  rail: "paNative_AttachmentRail_rail",
  item: "paNative_AttachmentRail_item",
  thumbnail: "paNative_AttachmentRail_thumbnail",
  remove: "paNative_AttachmentRail_remove",
  arrow: "paNative_AttachmentRail_arrow",
  arrowLeft: "paNative_AttachmentRail_arrowLeft",
  arrowRight: "paNative_AttachmentRail_arrowRight"
};

// plugins/pa-desktop-ui/vendor/dsh-composer/attachment/AttachmentRail.tsx
var WHEEL_LINE_PX = 16;
function pageBehavior() {
  const matchMedia = window.matchMedia;
  return matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
}
function AttachmentRail({ items, labels, renderItem }) {
  const railRef = (0, import_react3.useRef)(null);
  const countRef = (0, import_react3.useRef)(null);
  const [edges, setEdges] = (0, import_react3.useState)({ left: false, right: false });
  const updateEdges = (0, import_react3.useCallback)(() => {
    const el = railRef.current;
    if (el === null) return;
    const left = el.scrollLeft > 1;
    const right = el.scrollLeft < el.scrollWidth - el.clientWidth - 1;
    setEdges((prev) => prev.left === left && prev.right === right ? prev : { left, right });
  }, []);
  (0, import_react3.useLayoutEffect)(() => {
    const grew = countRef.current !== null && items.length > countRef.current;
    countRef.current = items.length;
    const el = railRef.current;
    if (el === null) return;
    if (grew) el.scrollLeft = el.scrollWidth - el.clientWidth;
    updateEdges();
  }, [items.length, updateEdges]);
  (0, import_react3.useEffect)(() => {
    const el = railRef.current;
    if (el === null) return;
    let disconnect = () => {
    };
    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(updateEdges);
      observer.observe(el);
      disconnect = () => {
        observer.disconnect();
      };
    }
    const onWheel = (event) => {
      if (event.deltaY === 0) return;
      const scale = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? WHEEL_LINE_PX : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? el.clientWidth : 1;
      event.preventDefault();
      el.scrollBy({
        left: event.deltaX !== 0 ? event.deltaX * scale : Math.sign(event.deltaY) * Math.min(Math.abs(event.deltaY) * scale, 60),
        behavior: "auto"
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      disconnect();
      el.removeEventListener("wheel", onWheel);
    };
  }, [updateEdges]);
  const page = (direction) => {
    const el = railRef.current;
    if (el === null) return;
    el.scrollBy({ left: direction * Math.max(el.clientWidth - 64, 200), behavior: pageBehavior() });
  };
  return /* @__PURE__ */ React.createElement("div", { className: paNative_AttachmentRail_default.root }, edges.left && /* @__PURE__ */ React.createElement(
    "button",
    {
      type: "button",
      className: clsx_default(paNative_AttachmentRail_default.arrow, paNative_AttachmentRail_default.arrowLeft),
      "aria-label": labels.scrollLeft,
      onClick: () => {
        page(-1);
      }
    },
    /* @__PURE__ */ React.createElement(import_dsh_client_ui_primitives4.IconChevronLeftOutlineRegular, null)
  ), /* @__PURE__ */ React.createElement(
    "div",
    {
      ref: railRef,
      className: paNative_AttachmentRail_default.rail,
      role: "group",
      "aria-label": labels.group,
      onScroll: updateEdges
    },
    items.map((item) => /* @__PURE__ */ React.createElement("div", { key: item.id, className: paNative_AttachmentRail_default.item }, renderItem(item)))
  ), edges.right && /* @__PURE__ */ React.createElement(
    "button",
    {
      type: "button",
      className: clsx_default(paNative_AttachmentRail_default.arrow, paNative_AttachmentRail_default.arrowRight),
      "aria-label": labels.scrollRight,
      onClick: () => {
        page(1);
      }
    },
    /* @__PURE__ */ React.createElement(import_dsh_client_ui_primitives4.IconChevronRightOutlineRegular, null)
  ));
}

// plugins/pa-desktop-ui/vendor/dsh-composer/attachment/DropOverlay.tsx
var import_react_dom2 = require("react-dom");

// plugins/pa-desktop-ui/vendor/dsh-composer/attachment/DropOverlay.module.css
var paNative_DropOverlay_default = {
  mask: "paNative_DropOverlay_mask",
  "fade-in": "paNative_DropOverlay_fade-in",
  wrap: "paNative_DropOverlay_wrap",
  illustration: "paNative_DropOverlay_illustration",
  title: "paNative_DropOverlay_title",
  desc: "paNative_DropOverlay_desc"
};

// plugins/pa-desktop-ui/vendor/dsh-composer/attachment/DropOverlay.tsx
function DropOverlay({ disabled, labels, target }) {
  return (0, import_react_dom2.createPortal)(
    /* @__PURE__ */ React.createElement("div", { className: paNative_DropOverlay_default.mask, role: "status" }, /* @__PURE__ */ React.createElement("div", { className: paNative_DropOverlay_default.wrap }, /* @__PURE__ */ React.createElement("div", { className: paNative_DropOverlay_default.illustration, "aria-hidden": "true" }, disabled ? /* @__PURE__ */ React.createElement(UploadDisabledIllustration, null) : /* @__PURE__ */ React.createElement(UploadIllustration, null)), /* @__PURE__ */ React.createElement("div", { className: paNative_DropOverlay_default.title }, labels.title), !disabled && labels.desc !== void 0 && /* @__PURE__ */ React.createElement("div", { className: paNative_DropOverlay_default.desc }, labels.desc))),
    target
  );
}
var UploadIllustration = () => /* @__PURE__ */ React.createElement("svg", { width: "115", height: "84", viewBox: "0 0 115 84", fill: "none", xmlns: "http://www.w3.org/2000/svg" }, /* @__PURE__ */ React.createElement("g", { clipPath: "url(#dshDropOverlayClip)" }, /* @__PURE__ */ React.createElement("rect", { y: "17.0742", width: "44.1832", height: "43.6431", rx: "12", transform: "rotate(-22.7338 0 17.0742)", fill: "#9CE5ED" }), /* @__PURE__ */ React.createElement("rect", { x: "73.4043", y: "8.54297", width: "43.7267", height: "50.5284", rx: "8", transform: "rotate(17.403 73.4043 8.54297)", fill: "#679EFE" }), /* @__PURE__ */ React.createElement("path", { d: "M30.4917 28.1369L40.8865 33.4564L37.2232 34.9524L29.5302 31.0159L26.7919 39.2122L23.1285 40.7082L26.8287 29.6338L16.8967 24.5516L20.5601 23.0556L27.7902 26.7549L30.3639 19.052L34.0273 17.556L30.4917 28.1369Z", fill: "white" }), /* @__PURE__ */ React.createElement("path", { d: "M77.5088 26.3047L101.057 33.7966", stroke: "white", strokeWidth: "3" }), /* @__PURE__ */ React.createElement("path", { d: "M72.2646 42.7871L86.3938 47.2823", stroke: "white", strokeWidth: "3" }), /* @__PURE__ */ React.createElement("path", { d: "M74.8867 34.5469L98.4353 42.0388", stroke: "white", strokeWidth: "3" }), /* @__PURE__ */ React.createElement("rect", { x: "31.583", y: "38.6641", width: "44.9157", height: "44.3666", rx: "12", transform: "rotate(-0.134233 31.583 38.6641)", fill: "#3964FE" }), /* @__PURE__ */ React.createElement("path", { d: "M38.9521 73.0337C39.6129 71.7086 41.7113 66.0937 43.5113 61.1663C44.1607 59.3885 46.7484 59.3923 47.4591 61.1465C48.9728 64.8828 50.7969 68.6922 51.9988 69.1925C54.2946 70.1482 57.9854 59.3573 68.0064 70.1801", stroke: "white", strokeWidth: "3" }), /* @__PURE__ */ React.createElement("circle", { cx: "60.6157", cy: "52.247", r: "4.38794", transform: "rotate(22.5996 60.6157 52.247)", fill: "white" })), /* @__PURE__ */ React.createElement("defs", null, /* @__PURE__ */ React.createElement("clipPath", { id: "dshDropOverlayClip" }, /* @__PURE__ */ React.createElement("rect", { width: "115", height: "84", fill: "white" }))));
var UploadDisabledIllustration = () => /* @__PURE__ */ React.createElement("svg", { width: "115", height: "84", viewBox: "0 0 115 84", fill: "none", xmlns: "http://www.w3.org/2000/svg" }, /* @__PURE__ */ React.createElement("path", { d: "M29.6829 4.63701L11.0677 12.4368C4.95519 14.998 2.07624 22.0294 4.6374 28.1419L12.2285 46.259C14.7896 52.3715 21.8211 55.2505 27.9336 52.6893L46.5488 44.8895C52.6613 42.3283 55.5403 35.2969 52.9791 29.1844L45.388 11.0673C42.8269 4.9548 35.7954 2.07585 29.6829 4.63701Z", fill: "#979DA6" }), /* @__PURE__ */ React.createElement("path", { d: "M30.4915 28.1375L40.8863 33.4569L37.223 34.9529L29.53 31.0165L26.7917 39.2128L23.1283 40.7088L26.8285 29.6344L16.8965 24.5522L20.5599 23.0562L27.79 26.7555L30.3637 19.0526L34.0271 17.5566L30.4915 28.1375Z", fill: "white" }), /* @__PURE__ */ React.createElement("path", { d: "M107.496 19.2285L81.0381 10.9357C76.8221 9.61423 72.333 11.9607 71.0116 16.1768L60.6844 49.1246C59.363 53.3406 61.7095 57.8297 65.9255 59.1511L92.383 67.4439C96.599 68.7654 101.088 66.4189 102.41 62.2029L112.737 29.255C114.058 25.039 111.712 20.55 107.496 19.2285Z", fill: "#979DA6" }), /* @__PURE__ */ React.createElement("path", { d: "M77.5088 26.3047L101.057 33.7967", stroke: "white", strokeWidth: "3" }), /* @__PURE__ */ React.createElement("path", { d: "M72.2646 42.7871L86.3938 47.2823", stroke: "white", strokeWidth: "3" }), /* @__PURE__ */ React.createElement("path", { d: "M74.8867 34.5469L98.4353 42.0388", stroke: "white", strokeWidth: "3" }), /* @__PURE__ */ React.createElement("path", { d: "M66.5798 30.1418L41.481 30.2006C33.5281 30.2193 27.0962 36.6815 27.1148 44.6343L27.172 69.0742C27.1907 77.0271 33.6529 83.459 41.6057 83.4404L66.7045 83.3816C74.6574 83.363 81.0894 76.9008 81.0707 68.9479L81.0135 44.5081C80.9949 36.5552 74.5327 30.1232 66.5798 30.1418Z", fill: "#F59E0B" }), /* @__PURE__ */ React.createElement("path", { d: "M54 70.7969C61.732 70.7969 68 64.5289 68 56.7969C68 49.0649 61.732 42.7969 54 42.7969C46.268 42.7969 40 49.0649 40 56.7969C40 64.5289 46.268 70.7969 54 70.7969Z", stroke: "white", strokeWidth: "3.5" }), /* @__PURE__ */ React.createElement("path", { d: "M44 46.7969L64 66.7969", stroke: "white", strokeWidth: "3.5", strokeLinecap: "round" }));

// plugins/pa-desktop-ui/vendor/dsh-composer/attachment/FileCard.tsx
var import_dsh_client_ui_primitives5 = require("@deepseek-ai/dsh-client-ui-primitives");

// plugins/pa-desktop-ui/vendor/dsh-composer/attachment/FileCard.module.css
var paNative_FileCard_default = {
  card: "paNative_FileCard_card",
  failed: "paNative_FileCard_failed",
  icon: "paNative_FileCard_icon",
  spinner: "paNative_FileCard_spinner",
  "file-card-spin": "paNative_FileCard_file-card-spin",
  body: "paNative_FileCard_body",
  retry: "paNative_FileCard_retry",
  name: "paNative_FileCard_name",
  meta: "paNative_FileCard_meta",
  metaFailed: "paNative_FileCard_metaFailed",
  remove: "paNative_FileCard_remove",
  removeFailed: "paNative_FileCard_removeFailed",
  progressTrack: "paNative_FileCard_progressTrack",
  progressBar: "paNative_FileCard_progressBar",
  "file-card-progress": "paNative_FileCard_file-card-progress"
};

// plugins/pa-desktop-ui/vendor/dsh-composer/attachment/FileCard.tsx
function FileCard({
  name,
  bytes,
  state,
  progress,
  labels,
  onRemove,
  onRetry
}) {
  const extension = (0, import_dsh_client_ui_primitives5.fileExtension)(name).toUpperCase().slice(0, 8);
  const meta = state === "uploading" ? labels.uploading : state === "error" ? labels.failed : [extension, (0, import_dsh_client_ui_primitives5.fileSizeText)(bytes)].filter((part) => part !== "").join(" ");
  const retryable = state === "error";
  return /* @__PURE__ */ React.createElement(
    "div",
    {
      className: `${paNative_FileCard_default.card}${retryable ? ` ${paNative_FileCard_default.failed}` : ""}`,
      title: name
    },
    /* @__PURE__ */ React.createElement("span", { className: paNative_FileCard_default.icon, "aria-hidden": true }, state === "uploading" ? /* @__PURE__ */ React.createElement("span", { className: paNative_FileCard_default.spinner }) : /* @__PURE__ */ React.createElement(import_dsh_client_ui_primitives5.FileTypeIcon, { path: name })),
    retryable ? /* @__PURE__ */ React.createElement("button", { type: "button", className: `${paNative_FileCard_default.body} ${paNative_FileCard_default.retry}`, "aria-label": labels.retry, onClick: onRetry }, /* @__PURE__ */ React.createElement("span", { className: paNative_FileCard_default.name }, name), /* @__PURE__ */ React.createElement("span", { className: `${paNative_FileCard_default.meta} ${paNative_FileCard_default.metaFailed}` }, meta)) : /* @__PURE__ */ React.createElement("span", { className: paNative_FileCard_default.body, "aria-label": labels.label }, /* @__PURE__ */ React.createElement("span", { className: paNative_FileCard_default.name }, name), /* @__PURE__ */ React.createElement("span", { className: paNative_FileCard_default.meta }, meta)),
    /* @__PURE__ */ React.createElement(
      "button",
      {
        type: "button",
        className: retryable ? `${paNative_FileCard_default.remove} ${paNative_FileCard_default.removeFailed}` : paNative_FileCard_default.remove,
        "aria-label": labels.remove,
        onClick: onRemove
      },
      /* @__PURE__ */ React.createElement(import_dsh_client_ui_primitives5.IconCloseFillRegular, { size: 12 })
    ),
    state === "uploading" && /* @__PURE__ */ React.createElement("span", { className: paNative_FileCard_default.progressTrack, "aria-hidden": true }, /* @__PURE__ */ React.createElement(
      "span",
      {
        className: paNative_FileCard_default.progressBar,
        style: progress === void 0 ? void 0 : { width: `${String(Math.min(1, Math.max(0, progress)) * 100)}%` }
      }
    ))
  );
}

// plugins/pa-desktop-ui/vendor/dsh-composer/attachment/client/ComposerAttachments.tsx
var import_dsh_client_ui_primitives7 = require("@deepseek-ai/dsh-client-ui-primitives");

// plugins/pa-desktop-ui/vendor/dsh-composer/attachment/client/labels.ts
function lightboxLabels(t) {
  return { dialog: t("image.preview"), close: t("image.closePreview") };
}
function messageImageLabels(t) {
  return {
    image: t("image.label"),
    open: t("image.openOriginal"),
    openNamed: (label) => t("image.openOriginalLabel", { label }),
    loading: t("image.loading"),
    loadFailed: t("image.loadFailed"),
    lightbox: lightboxLabels(t)
  };
}
function dropOverlayLabels(t, accepting, limits) {
  if (!accepting) return { title: t("attachment.dropBlocked") };
  return {
    title: t("attachment.dropTitle"),
    desc: limits === void 0 ? void 0 : t("attachment.dropDesc", limits)
  };
}
function fileCardLabels(t, name) {
  return {
    label: t("file.pending"),
    remove: t("file.remove", { name }),
    uploading: t("file.uploading"),
    failed: t("file.uploadFailed"),
    retry: t("file.retry", { name })
  };
}
function attachmentRailLabels(t) {
  return {
    group: t("attachment.pending"),
    scrollLeft: t("attachment.scrollLeft"),
    scrollRight: t("attachment.scrollRight")
  };
}

// plugins/pa-desktop-ui/vendor/dsh-composer/attachment/client/drop-events.ts
var FILE_DRAG_TOKEN_TYPE = "application/x-pa-unused-file-drag";
function droppedDirectories(dataTransfer, files) {
  const directories = /* @__PURE__ */ new Set();
  let fileIndex = 0;
  for (const item of dataTransfer.items) {
    if (item.kind !== "file") continue;
    const file = files[fileIndex++];
    if (typeof item.webkitGetAsEntry !== "function") continue;
    if (item.webkitGetAsEntry()?.isDirectory !== true) continue;
    if (file !== void 0) directories.add(file);
  }
  return directories;
}
function installDocumentDropEvents(target, canAcceptDrop, onAddFiles, dragDepth, setDragActive, readFileDrag) {
  const fileTransfer = (event) => {
    const dataTransfer = event.dataTransfer;
    if (dataTransfer === null || !dataTransfer.types.includes("Files") && !dataTransfer.types.includes(FILE_DRAG_TOKEN_TYPE)) return null;
    if (dataTransfer.types.includes(FILE_DRAG_TOKEN_TYPE) && (!(event.target instanceof Element) || event.target.closest("[data-composer-card]") === null)) return null;
    return dataTransfer;
  };
  const reset = () => {
    dragDepth.current = 0;
    setDragActive(false);
  };
  const onDragEnter = (event) => {
    const dataTransfer = fileTransfer(event);
    if (dataTransfer === null) return;
    event.preventDefault();
    event.stopPropagation();
    dragDepth.current += 1;
    if (!dataTransfer.types.includes(FILE_DRAG_TOKEN_TYPE)) setDragActive(true);
  };
  const onDragOver = (event) => {
    const dataTransfer = fileTransfer(event);
    if (dataTransfer === null) return;
    event.preventDefault();
    event.stopPropagation();
    dataTransfer.dropEffect = canAcceptDrop ? "copy" : "none";
  };
  const onDragLeave = (event) => {
    if (fileTransfer(event) === null) return;
    event.stopPropagation();
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setDragActive(false);
    const leftViewport = event.clientX <= 0 || event.clientY <= 0 || event.clientX >= window.innerWidth || event.clientY >= window.innerHeight;
    if ((event.target === document.documentElement || event.target === document.body) && leftViewport) reset();
  };
  const onDrop = (event) => {
    const dataTransfer = fileTransfer(event);
    if (dataTransfer === null) return;
    event.preventDefault();
    event.stopPropagation();
    reset();
    if (canAcceptDrop) {
      const image = dataTransfer.types.includes(FILE_DRAG_TOKEN_TYPE) ? readFileDrag(dataTransfer) : void 0;
      const files = image === void 0 ? [...dataTransfer.files] : [image];
      if (files.length > 0) onAddFiles(files, droppedDirectories(dataTransfer, files));
    }
  };
  target.addEventListener("dragenter", onDragEnter);
  target.addEventListener("dragover", onDragOver);
  target.addEventListener("dragleave", onDragLeave);
  target.addEventListener("drop", onDrop);
  window.addEventListener("dragend", reset);
  return () => {
    target.removeEventListener("dragenter", onDragEnter);
    target.removeEventListener("dragover", onDragOver);
    target.removeEventListener("dragleave", onDragLeave);
    target.removeEventListener("drop", onDrop);
    window.removeEventListener("dragend", reset);
  };
}

// plugins/pa-desktop-ui/vendor/dsh-composer/attachment/client/ComposerAttachments.module.css
var paNative_ComposerAttachments_default = {
  rail: "paNative_ComposerAttachments_rail",
  imageItem: "paNative_ComposerAttachments_imageItem",
  thumbnail: "paNative_ComposerAttachments_thumbnail",
  thumbnailFailed: "paNative_ComposerAttachments_thumbnailFailed",
  thumbnailRefused: "paNative_ComposerAttachments_thumbnailRefused",
  failureGlyph: "paNative_ComposerAttachments_failureGlyph",
  progressTrack: "paNative_ComposerAttachments_progressTrack",
  progressBar: "paNative_ComposerAttachments_progressBar",
  "image-upload-progress": "paNative_ComposerAttachments_image-upload-progress",
  remove: "paNative_ComposerAttachments_remove"
};

// plugins/pa-desktop-ui/vendor/dsh-composer/attachment/client/ComposerAttachments.tsx
function ComposerAttachments({
  dropTarget,
  attachments,
  canAcceptDrop,
  onAddFiles,
  onRemoveAttachment,
  uploads,
  onRetryFile,
  uploadFailureText,
  dropLimits,
  t,
  readFileDrag
}) {
  const [preview, setPreview] = (0, import_react4.useState)(null);
  const [dragActive, setDragActive] = (0, import_react4.useState)(false);
  const dragDepth = (0, import_react4.useRef)(0);
  const closePreview = (0, import_react4.useCallback)(() => {
    setPreview(null);
  }, []);
  (0, import_react4.useEffect)(() => {
    if (preview !== null && !attachments.some((attachment) => attachment.id === preview.id)) setPreview(null);
  }, [attachments, preview]);
  (0, import_react4.useEffect)(() => {
    if (!dropTarget.current) return;
    return installDocumentDropEvents(dropTarget.current, canAcceptDrop, onAddFiles, dragDepth, setDragActive, readFileDrag);
  }, [dropTarget, canAcceptDrop, onAddFiles, readFileDrag]);
  const railItems = (0, import_react4.useMemo)(() => attachments.map((attachment) => ({
    id: attachment.id,
    attachment
  })), [attachments]);
  return /* @__PURE__ */ React.createElement(React.Fragment, null, dragActive && dropTarget.current && /* @__PURE__ */ React.createElement(
    DropOverlay,
    {
      target: dropTarget.current,
      disabled: !canAcceptDrop,
      labels: dropOverlayLabels(t, canAcceptDrop, dropLimits)
    }
  ), railItems.length > 0 && /* @__PURE__ */ React.createElement("div", { className: paNative_ComposerAttachments_default.rail }, /* @__PURE__ */ React.createElement(
    AttachmentRail,
    {
      items: railItems,
      labels: attachmentRailLabels(t),
      renderItem: (item) => {
        const attachment = item.attachment;
        if (attachment.kind === "file") {
          const upload2 = uploads[attachment.id];
          return /* @__PURE__ */ React.createElement(
            FileCard,
            {
              name: attachment.file.name || t("file.label"),
              bytes: attachment.file.size,
              state: upload2 === void 0 || upload2.status === "uploading" ? "uploading" : upload2.status === "ready" ? "ready" : "error",
              ...upload2?.status === "uploading" && upload2.total !== void 0 && upload2.total > 0 ? { progress: upload2.loaded / upload2.total } : {},
              labels: fileCardLabels(t, attachment.file.name),
              onRemove: () => {
                onRemoveAttachment(attachment.id);
              },
              onRetry: () => {
                onRetryFile(attachment.id);
              }
            }
          );
        }
        const upload = uploads[attachment.id];
        const name = attachment.file.name || t("image.pending");
        const refusal = upload?.status === "error" && upload.reason !== void 0 ? uploadFailureText(upload.reason) : void 0;
        return /* @__PURE__ */ React.createElement("div", { className: paNative_ComposerAttachments_default.imageItem }, refusal !== void 0 ? /* @__PURE__ */ React.createElement(import_dsh_client_ui_primitives6.Tooltip, { label: refusal, side: "top", delayMs: 300, portal: true, openOnClick: true }, /* @__PURE__ */ React.createElement(
          "button",
          {
            type: "button",
            className: `${paNative_ComposerAttachments_default.thumbnail} ${paNative_ComposerAttachments_default.thumbnailFailed} ${paNative_ComposerAttachments_default.thumbnailRefused}`,
            "aria-label": refusal
          },
          /* @__PURE__ */ React.createElement("img", { src: attachment.previewUrl, alt: "" }),
          /* @__PURE__ */ React.createElement("span", { className: paNative_ComposerAttachments_default.failureGlyph, "aria-hidden": true }, /* @__PURE__ */ React.createElement(import_dsh_client_ui_primitives6.IconWarningOutlineRegular, { size: 16 }))
        )) : upload?.status === "error" ? /* @__PURE__ */ React.createElement(import_dsh_client_ui_primitives6.Tooltip, { label: t("file.uploadFailed"), side: "top", delayMs: 300, portal: true }, /* @__PURE__ */ React.createElement(
          "button",
          {
            type: "button",
            className: `${paNative_ComposerAttachments_default.thumbnail} ${paNative_ComposerAttachments_default.thumbnailFailed}`,
            "aria-label": t("file.retry", { name }),
            onClick: () => {
              onRetryFile(attachment.id);
            }
          },
          /* @__PURE__ */ React.createElement("img", { src: attachment.previewUrl, alt: "" }),
          /* @__PURE__ */ React.createElement("span", { className: paNative_ComposerAttachments_default.failureGlyph, "aria-hidden": true }, /* @__PURE__ */ React.createElement(import_dsh_client_ui_primitives6.IconRefreshOutlineRegular, { size: 16 }))
        )) : /* @__PURE__ */ React.createElement(
          "button",
          {
            type: "button",
            className: paNative_ComposerAttachments_default.thumbnail,
            title: t("image.openOriginal"),
            "aria-busy": upload?.status === "uploading",
            onClick: () => {
              setPreview(attachment);
            }
          },
          /* @__PURE__ */ React.createElement("img", { src: attachment.previewUrl, alt: name })
        ), upload?.status === "uploading" && /* @__PURE__ */ React.createElement("span", { className: paNative_ComposerAttachments_default.progressTrack, "aria-hidden": true }, /* @__PURE__ */ React.createElement(
          "span",
          {
            className: paNative_ComposerAttachments_default.progressBar,
            style: upload.total === void 0 || upload.total <= 0 ? void 0 : { width: `${String(Math.min(1, upload.loaded / upload.total) * 100)}%` }
          }
        )), /* @__PURE__ */ React.createElement(
          "button",
          {
            type: "button",
            className: paNative_ComposerAttachments_default.remove,
            "aria-label": t("image.remove", { name }),
            onClick: () => {
              onRemoveAttachment(attachment.id);
            }
          },
          /* @__PURE__ */ React.createElement(import_dsh_client_ui_primitives6.IconCloseFillRegular, { size: 12 })
        ));
      }
    }
  )), preview !== null && /* @__PURE__ */ React.createElement(
    import_dsh_client_ui_primitives7.ImageLightbox,
    {
      src: preview.previewUrl,
      alt: preview.file.name || t("image.original"),
      labels: lightboxLabels(t),
      onClose: closePreview
    }
  ));
}

// plugins/pa-desktop-ui/vendor/dsh-composer/attachment/MessageFile.tsx
var import_dsh_client_ui_primitives8 = require("@deepseek-ai/dsh-client-ui-primitives");

// plugins/pa-desktop-ui/vendor/dsh-composer/attachment/MessageFile.module.css
var paNative_MessageFile_default = {
  fileCard: "paNative_MessageFile_fileCard",
  fileIcon: "paNative_MessageFile_fileIcon",
  fileContent: "paNative_MessageFile_fileContent",
  fileName: "paNative_MessageFile_fileName",
  fileMeta: "paNative_MessageFile_fileMeta"
};

// plugins/pa-desktop-ui/vendor/dsh-composer/attachment/MessageFile.tsx
function MessageFile({ file, onOpen }) {
  return /* @__PURE__ */ React.createElement("button", { type: "button", onClick: onOpen, "aria-label": `\u4E0B\u8F7D ${file.name}`, className: paNative_MessageFile_default.fileCard, title: file.name }, /* @__PURE__ */ React.createElement(import_dsh_client_ui_primitives8.FileTypeIcon, { path: file.name, className: paNative_MessageFile_default.fileIcon }), /* @__PURE__ */ React.createElement("span", { className: paNative_MessageFile_default.fileContent }, /* @__PURE__ */ React.createElement("span", { className: paNative_MessageFile_default.fileName }, file.name), /* @__PURE__ */ React.createElement("span", { className: paNative_MessageFile_default.fileMeta }, [(0, import_dsh_client_ui_primitives8.fileExtension)(file.name).toUpperCase().slice(0, 8), (0, import_dsh_client_ui_primitives8.fileSizeText)(file.bytes)].filter(Boolean).join(" "))));
}

// plugins/pa-desktop-ui/vendor/dsh-composer/attachment/MessageImage.tsx
var import_react5 = require("react");
var import_dsh_client_ui_primitives9 = require("@deepseek-ai/dsh-client-ui-primitives");

// plugins/pa-desktop-ui/vendor/dsh-composer/attachment/MessageImage.module.css
var paNative_MessageImage_default = {
  gallery: "paNative_MessageImage_gallery",
  frame: "paNative_MessageImage_frame",
  loading: "paNative_MessageImage_loading",
  error: "paNative_MessageImage_error",
  spinner: "paNative_MessageImage_spinner",
  "spinner-rotate": "paNative_MessageImage_spinner-rotate"
};

// plugins/pa-desktop-ui/vendor/dsh-composer/attachment/MessageImage.tsx
function singleFit(dimensions) {
  const natural = dimensions.width / dimensions.height;
  const ratio = Math.min(4, Math.max(0.25, natural));
  const box = ratio >= 1 ? { width: 240, height: 240 / ratio } : { width: 240 * ratio, height: 240 };
  const scale = Math.min(1, dimensions.width / box.width, dimensions.height / box.height);
  return {
    width: Math.max(1, Math.round(box.width * scale)),
    height: Math.max(1, Math.round(box.height * scale)),
    objectPosition: natural < 0.25 ? "center top" : natural > 4 ? "left center" : "center"
  };
}
function dimensionsOf(image) {
  if ("attachment" in image) return image.attachment;
  return image.preview.width !== void 0 && image.preview.height !== void 0 ? { width: image.preview.width, height: image.preview.height } : void 0;
}
function MessageImage({ image, load, variant, labels, fileDrag, getTriggerProps }) {
  const preview = "preview" in image ? image.preview : void 0;
  const attachment = "attachment" in image ? image.attachment : void 0;
  const [loaded, setLoaded] = (0, import_react5.useState)(() => attachment === void 0 ? null : load.peek?.(attachment) ?? null);
  const [error, setError] = (0, import_react5.useState)(false);
  const [open, setOpen] = (0, import_react5.useState)(false);
  const [attempt, setAttempt] = (0, import_react5.useState)(0);
  const request = (0, import_react5.useCallback)(() => {
    setAttempt((a) => a + 1);
  }, []);
  const close = (0, import_react5.useCallback)(() => {
    setOpen(false);
  }, []);
  const dimensions = (0, import_react5.useMemo)(() => dimensionsOf(image), [image]);
  const fit = (0, import_react5.useMemo)(
    () => {
      if (variant !== "single") return void 0;
      return dimensions === void 0 ? { width: 240, height: 240, objectPosition: "center" } : singleFit(dimensions);
    },
    [dimensions, variant]
  );
  (0, import_react5.useEffect)(() => {
    if (attachment === void 0) return;
    let live = true;
    setError(false);
    setLoaded(load.peek?.(attachment) ?? null);
    void load(attachment).then((url) => {
      if (live) setLoaded(url);
    }).catch(() => {
      if (live) setError(true);
    });
    return () => {
      live = false;
    };
  }, [attachment, load, attempt]);
  const src = preview?.url ?? loaded;
  const label = ("attachment" in image ? image.label : void 0) ?? preview?.name ?? attachment?.name ?? labels.image;
  const contextMenuProps = getTriggerProps(src === null ? void 0 : { kind: "image", value: {
    url: src,
    name: label,
    ...attachment === void 0 ? {} : { mediaType: attachment.mediaType }
  } });
  const loadingThumbnail = variant === "thumbnail" && src === null;
  if (error) return /* @__PURE__ */ React.createElement(
    "button",
    {
      type: "button",
      className: paNative_MessageImage_default.error,
      "data-variant": variant,
      title: variant === "thumbnail" ? labels.loadFailed : void 0,
      "aria-label": variant === "thumbnail" ? labels.loadFailed : void 0,
      onClick: request
    },
    variant === "thumbnail" ? /* @__PURE__ */ React.createElement("span", { "aria-hidden": "true" }, /* @__PURE__ */ React.createElement(import_dsh_client_ui_primitives9.IconRefreshOutlineRegular, null)) : labels.loadFailed
  );
  return /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement(
    "button",
    {
      type: "button",
      className: paNative_MessageImage_default.frame,
      "data-variant": variant,
      style: fit === void 0 ? void 0 : { width: fit.width, height: fit.height },
      title: loadingThumbnail ? labels.loading : labels.open,
      "aria-label": loadingThumbnail ? labels.loading : labels.openNamed(label),
      "aria-busy": loadingThumbnail || void 0,
      ...contextMenuProps,
      onClick: () => {
        if (src !== null) setOpen(true);
      }
    },
    src === null ? /* @__PURE__ */ React.createElement("span", { className: paNative_MessageImage_default.loading, "aria-hidden": loadingThumbnail || void 0 }, loadingThumbnail ? /* @__PURE__ */ React.createElement(import_dsh_client_ui_primitives9.IconLoadingOutlineRegular, { className: paNative_MessageImage_default.spinner }) : labels.loading) : /* @__PURE__ */ React.createElement(
      "img",
      {
        draggable: false,
        src,
        alt: label,
        style: fit === void 0 ? void 0 : { objectPosition: fit.objectPosition }
      }
    )
  ), open && src !== null && /* @__PURE__ */ React.createElement(
    import_dsh_client_ui_primitives9.ImageLightbox,
    {
      src,
      alt: label,
      labels: labels.lightbox,
      onClose: close,
      contextMenuProps
    }
  ));
}

return { ...module.exports, css: "/* plugins/pa-desktop-ui/vendor/dsh-composer/model/ModelSelect.module.css */\n.paNative_ModelSelect_root {\n  position: relative;\n  min-width: 0;\n}\n.paNative_ModelSelect_trigger {\n  anchor-name: var(--dsh-model-anchor);\n  display: flex;\n  align-items: center;\n  gap: 4px;\n  min-width: 0;\n  max-width: 360px;\n  height: 28px;\n  padding: 0 4px 0 8px;\n  border: none;\n  border-radius: var(--dsw-radius-sm);\n  outline: none;\n  background: transparent;\n  color: var(--dsw-alias-label-secondary);\n  font-size: 13px;\n  line-height: 20px;\n  font-weight: 400;\n  cursor: pointer;\n}\n@media (hover: hover) {\n  .paNative_ModelSelect_trigger:hover:not(:disabled) {\n    background: var(--dsw-alias-interactive-bg-hover);\n  }\n}\n.paNative_ModelSelect_trigger:focus-visible:not([data-selection-focus]) {\n  box-shadow: 0 0 0 2px var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));\n}\n.paNative_ModelSelect_trigger:disabled {\n  color: var(--dsw-alias-label-dimmed);\n  cursor: default;\n}\n.paNative_ModelSelect_triggerLabel {\n  min-width: 0;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n.paNative_ModelSelect_triggerEffort {\n  flex-shrink: 1000;\n  min-width: 0;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n  color: var(--dsw-alias-label-caption);\n}\n.paNative_ModelSelect_triggerIcon {\n  display: var(--dsh-composer-model-icon-display, none);\n  flex: 0 0 auto;\n}\n.paNative_ModelSelect_triggerLabel,\n.paNative_ModelSelect_triggerEffort {\n  display: var(--dsh-composer-model-text-display, block);\n}\n.paNative_ModelSelect_chevron {\n  flex: 0 0 auto;\n  color: var(--dsw-alias-label-caption);\n  transition: transform 120ms ease;\n}\n.paNative_ModelSelect_chevronOpen {\n  transform: rotate(180deg);\n}\n.paNative_ModelSelect_menu {\n  box-sizing: border-box;\n  position: fixed;\n  position-anchor: var(--dsh-model-anchor);\n  top: max(12px, var(--dsh-frame-overlay-top, 12px));\n  left: 12px;\n  right: anchor(right);\n  bottom: calc(anchor(top) + 8px);\n  align-self: safe end;\n  justify-self: safe end;\n  margin: 0;\n  z-index: 1100;\n  display: flex;\n  flex-direction: column;\n  width: fit-content;\n  height: fit-content;\n  min-width: min(240px, calc(100vw - 24px));\n  max-width: min(420px, calc(100vw - 24px));\n  max-height: min(360px, calc(100dvh - 96px));\n  overflow: hidden;\n  padding: 4px;\n  border: 0;\n  --dsw-elevation-stroke-color: var(--dsw-alias-border-l1);\n  box-shadow: var(--dsw-elevation-prominent);\n  color: var(--dsw-alias-label-primary);\n  --dsh-scrollbar-thumb: var(--dsw-alias-scrollbar-bg-l2);\n  --dsh-scrollbar-thumb-hover: var(--dsw-alias-scrollbar-hover-l2);\n}\n.paNative_ModelSelect_status,\n.paNative_ModelSelect_empty {\n  padding: 8px;\n  color: var(--dsw-alias-label-tertiary);\n  font-size: 12px;\n  line-height: 18px;\n}\n.paNative_ModelSelect_error,\n.paNative_ModelSelect_warning {\n  display: flex;\n  align-items: flex-start;\n  justify-content: space-between;\n  gap: 6px;\n  margin-bottom: 3px;\n  padding: 6px 7px;\n  border-radius: var(--dsw-radius-md);\n  background: var(--dsw-alias-interactive-bg-hover-danger);\n  color: var(--dsw-alias-state-error-primary);\n  font-size: 11px;\n  line-height: 16px;\n}\n.paNative_ModelSelect_warning {\n  background: var(--dsw-alias-bg-module-platform);\n  color: var(--dsw-alias-state-warn-label);\n}\n.paNative_ModelSelect_retry {\n  flex: 0 0 auto;\n  padding: 0;\n  border: none;\n  background: transparent;\n  color: inherit;\n  font: inherit;\n  font-weight: 600;\n  cursor: pointer;\n}\n.paNative_ModelSelect_searchRow {\n  position: relative;\n  flex-shrink: 0;\n  margin: 2px 0 3px;\n}\n.paNative_ModelSelect_searchRow .paNative_ModelSelect_search {\n  display: flex;\n  height: auto;\n  padding: 5px 7px;\n  border: 0 solid transparent;\n  border-radius: var(--dsw-radius-md);\n  background: transparent;\n}\n.paNative_ModelSelect_searchRow .paNative_ModelSelect_searchWithQuery {\n  padding-right: 34px;\n}\n.paNative_ModelSelect_searchClear {\n  position: absolute;\n  top: 50%;\n  right: 4px;\n  transform: translateY(-50%);\n  display: inline-flex;\n  align-items: center;\n  justify-content: center;\n  width: 24px;\n  height: 24px;\n  padding: 0;\n  border: none;\n  border-radius: 50%;\n  corner-shape: round;\n  background: transparent;\n  color: var(--dsw-alias-label-secondary);\n  cursor: pointer;\n}\n.paNative_ModelSelect_searchClear:focus-visible {\n  outline: none;\n  background: var(--dsw-alias-interactive-bg-hover);\n}\n@media (hover: hover) {\n  .paNative_ModelSelect_searchClear:hover {\n    outline: none;\n    background: var(--dsw-alias-interactive-bg-hover);\n  }\n}\n.paNative_ModelSelect_searchRow .paNative_ModelSelect_search:focus-within {\n  border-color: transparent;\n}\n.paNative_ModelSelect_searchRow .paNative_ModelSelect_search input {\n  padding: 0;\n  font-size: 12px;\n  line-height: normal;\n}\n@media (pointer: coarse) {\n  .paNative_ModelSelect_searchRow .paNative_ModelSelect_search input {\n    font-size: 16px;\n  }\n}\n.paNative_ModelSelect_searchRow .paNative_ModelSelect_search input::placeholder {\n  color: var(--dsw-alias-label-caption);\n}\n.paNative_ModelSelect_groups:not([hidden]) {\n  min-height: 0;\n  overflow-x: hidden;\n  overflow-y: auto;\n}\n.paNative_ModelSelect_option {\n  box-sizing: border-box;\n  display: flex;\n  align-items: center;\n  gap: 6px;\n  width: auto;\n  min-width: 100%;\n  min-height: 34px;\n  padding: 5px 7px;\n  border: none;\n  border-radius: var(--dsw-radius-md);\n  outline: none;\n  background: transparent;\n  color: inherit;\n  text-align: left;\n  cursor: pointer;\n}\n.paNative_ModelSelect_option:focus-visible,\n.paNative_ModelSelect_optionActive:not(:disabled) {\n  background: var(--dsw-alias-interactive-bg-hover);\n}\n.paNative_ModelSelect_modelOption {\n  max-width: 100%;\n}\n@media (hover: hover) {\n  .paNative_ModelSelect_option:not(.paNative_ModelSelect_modelOption):hover:not(:disabled) {\n    background: var(--dsw-alias-interactive-bg-hover);\n  }\n}\n.paNative_ModelSelect_selected {\n  background: transparent;\n}\n.paNative_ModelSelect_option:disabled {\n  color: var(--dsw-alias-label-dimmed);\n  cursor: default;\n}\n.paNative_ModelSelect_optionCopy {\n  display: flex;\n  flex: 1;\n  flex-direction: column;\n  min-width: 0;\n}\n.paNative_ModelSelect_modelName {\n  overflow: hidden;\n  color: inherit;\n  font-size: 13px;\n  line-height: 18px;\n  font-weight: 400;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n.paNative_ModelSelect_badgedName {\n  display: inline-flex;\n  align-items: center;\n  max-width: 100%;\n  gap: 4px;\n  vertical-align: baseline;\n  white-space: nowrap;\n}\n.paNative_ModelSelect_badgedNameText {\n  min-width: 0;\n  overflow: hidden;\n  text-overflow: ellipsis;\n}\n.paNative_ModelSelect_badge {\n  flex: none;\n}\n.paNative_ModelSelect_check {\n  display: grid;\n  place-items: center;\n  flex: 0 0 14px;\n  color: var(--dsw-alias-label-primary);\n}\n.paNative_ModelSelect_check svg {\n  width: 14px;\n  height: 14px;\n}\n.paNative_ModelSelect_cell {\n  box-sizing: border-box;\n  display: flex;\n  align-items: center;\n  gap: 6px;\n  width: auto;\n  min-width: 100%;\n  height: 34px;\n  padding: 0 8px;\n  border: none;\n  border-radius: var(--dsw-radius-md);\n  background: transparent;\n  color: var(--dsw-alias-label-primary);\n  font-size: 13px;\n  line-height: 20px;\n  cursor: pointer;\n  text-align: left;\n  outline: none;\n}\n.paNative_ModelSelect_cell:focus-visible {\n  background: var(--dsw-alias-interactive-bg-hover);\n}\n@media (hover: hover) {\n  .paNative_ModelSelect_cell:hover {\n    background: var(--dsw-alias-interactive-bg-hover);\n  }\n}\n.paNative_ModelSelect_cellLabel {\n  flex: 0 0 auto;\n  white-space: nowrap;\n}\n.paNative_ModelSelect_cellValue {\n  flex: 1 1 auto;\n  min-width: 0;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n  text-align: right;\n  color: var(--dsw-alias-label-tertiary);\n}\n.paNative_ModelSelect_cellChevron {\n  flex: 0 0 auto;\n  width: 12px;\n  height: 12px;\n  color: var(--dsw-alias-menu-icon);\n}\n\n/* plugins/pa-desktop-ui/vendor/dsh-composer/permission/PermissionSelect.module.css */\n.paNative_PermissionSelect_trigger {\n  display: inline-flex;\n  align-items: center;\n  gap: 4px;\n  min-width: 0;\n  max-width: 220px;\n  height: 28px;\n  padding: 0 4px 0 8px;\n  border: none;\n  border-radius: var(--dsw-radius-sm);\n  outline: none;\n  background: transparent;\n  color: var(--dsw-alias-label-secondary);\n  font-size: 13px;\n  line-height: 20px;\n  font-weight: 500;\n  cursor: pointer;\n}\n@media (hover: hover) {\n  .paNative_PermissionSelect_trigger:hover:not(:disabled) {\n    background: var(--dsw-alias-interactive-bg-hover);\n  }\n}\n.paNative_PermissionSelect_trigger:focus-visible {\n  box-shadow: 0 0 0 2px var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));\n}\n.paNative_PermissionSelect_trigger:disabled {\n  color: var(--dsw-alias-label-dimmed);\n  cursor: default;\n}\n.paNative_PermissionSelect_triggerIcon {\n  display: inline-flex;\n  flex: 0 0 auto;\n}\n.paNative_PermissionSelect_triggerIcon svg {\n  width: 14px;\n  height: 14px;\n}\n.paNative_PermissionSelect_triggerLabel {\n  min-width: 0;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n.paNative_PermissionSelect_optionLabel {\n  display: inline-flex;\n  align-items: center;\n  gap: 4px;\n  min-width: 0;\n  max-width: 100%;\n}\n.paNative_PermissionSelect_optionLabelText {\n  min-width: 0;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n.paNative_PermissionSelect_badge {\n  flex: none;\n  color: var(--dsw-alias-label-tertiary);\n  font-size: 8px;\n  line-height: 10px;\n  font-weight: 500;\n  letter-spacing: 0.2px;\n}\n.paNative_PermissionSelect_chevron {\n  display: inline-flex;\n  flex: 0 0 auto;\n  color: var(--dsw-alias-label-caption);\n  transition: transform 120ms ease;\n}\n@container (max-width: 460px) {\n  .paNative_PermissionSelect_trigger:has(.paNative_PermissionSelect_triggerIcon) .paNative_PermissionSelect_triggerLabel {\n    display: none;\n  }\n}\n.paNative_PermissionSelect_chevronOpen {\n  transform: rotate(180deg);\n}\n\n/* plugins/pa-desktop-ui/vendor/dsh-composer/attachment/AttachmentRail.module.css */\n.paNative_AttachmentRail_root {\n  position: relative;\n  min-width: 0;\n}\n.paNative_AttachmentRail_rail {\n  display: flex;\n  align-items: stretch;\n  gap: 10px;\n  overflow-x: auto;\n  overflow-y: hidden;\n  scrollbar-width: none;\n  --dsh-scrollbar-thumb: var(--dsw-alias-scrollbar-bg-l2);\n  --dsh-scrollbar-thumb-hover: var(--dsw-alias-scrollbar-hover-l2);\n}\n.paNative_AttachmentRail_rail::-webkit-scrollbar {\n  display: none;\n}\n.paNative_AttachmentRail_item {\n  flex: none;\n  height: 64px;\n}\n.paNative_AttachmentRail_thumbnail {\n  width: 64px;\n  height: 64px;\n  padding: 0;\n  overflow: hidden;\n  border: 0.5px solid var(--dsw-alias-border-l2-darkmode-thin);\n  border-radius: var(--dsw-radius-xl);\n  background: var(--dsw-alias-interactive-bg-hover);\n  cursor: zoom-in;\n}\n.paNative_AttachmentRail_thumbnail img {\n  display: block;\n  width: 100%;\n  height: 100%;\n  object-fit: cover;\n}\n.paNative_AttachmentRail_remove {\n  position: absolute;\n  top: 4px;\n  right: 4px;\n  z-index: 1;\n  display: grid;\n  place-items: center;\n  width: 18px;\n  height: 18px;\n  padding: 0;\n  border: none;\n  border-radius: 50%;\n  corner-shape: round;\n  background: var(--dsw-alias-button-contrast-fill);\n  color: var(--dsw-alias-label-primary-inverted);\n  cursor: pointer;\n  opacity: 0;\n  transition: opacity 0.2s ease-in-out;\n}\n.paNative_AttachmentRail_remove:focus-visible {\n  opacity: 1;\n}\n@media (hover: hover) {\n  .paNative_AttachmentRail_item:hover .paNative_AttachmentRail_remove {\n    opacity: 1;\n  }\n}\n@media (hover: none), (pointer: coarse) {\n  .paNative_AttachmentRail_remove {\n    opacity: 1;\n  }\n}\n@media (prefers-reduced-motion: reduce) {\n  .paNative_AttachmentRail_remove {\n    transition: none;\n  }\n}\n.paNative_AttachmentRail_arrow {\n  position: absolute;\n  top: 50%;\n  z-index: 2;\n  display: grid;\n  place-items: center;\n  width: 24px;\n  height: 24px;\n  padding: 0;\n  border: 0;\n  --dsw-elevation-stroke-color: var(--dsw-alias-border-l2-darkmode-thin);\n  border-radius: 999px;\n  corner-shape: round;\n  background: var(--dsw-specific-input-major);\n  color: var(--dsw-alias-label-secondary);\n  box-shadow: var(--dsw-elevation-panel);\n  cursor: pointer;\n  transform: translateY(-50%);\n}\n@media (hover: hover) {\n  .paNative_AttachmentRail_arrow:hover {\n    background: var(--dsw-alias-interactive-bg-hover-solid);\n  }\n}\n.paNative_AttachmentRail_arrowLeft {\n  left: 4px;\n}\n.paNative_AttachmentRail_arrowRight {\n  right: 4px;\n}\n\n/* plugins/pa-desktop-ui/vendor/dsh-composer/attachment/DropOverlay.module.css */\n.paNative_DropOverlay_mask {\n  position: absolute;\n  inset: 0;\n  z-index: 1000;\n  display: flex;\n  align-items: center;\n  justify-content: center;\n  pointer-events: none;\n  background-color: var(--dsw-alias-bg-mask-drop);\n  backdrop-filter: blur(10px);\n  animation: paNative_DropOverlay_fade-in 160ms ease-out;\n}\n@keyframes paNative_DropOverlay_fade-in {\n  from {\n    opacity: 0;\n  }\n  to {\n    opacity: 1;\n  }\n}\n@media (prefers-reduced-motion: reduce) {\n  .paNative_DropOverlay_mask {\n    animation: none;\n  }\n}\n.paNative_DropOverlay_wrap {\n  display: flex;\n  flex-direction: column;\n  align-items: center;\n  margin-top: -3%;\n  padding: 0 40px;\n  color: var(--dsw-alias-label-primary);\n  text-align: center;\n}\n.paNative_DropOverlay_illustration {\n  width: 115px;\n  height: 84px;\n}\n.paNative_DropOverlay_title {\n  margin-top: 16px;\n  font: var(--dsw-font-l-20);\n}\n.paNative_DropOverlay_desc {\n  margin-top: 16px;\n  font: var(--dsw-font-s-14);\n  color: var(--dsw-alias-label-tertiary);\n  white-space: pre-wrap;\n}\n\n/* plugins/pa-desktop-ui/vendor/dsh-composer/attachment/FileCard.module.css */\n.paNative_FileCard_card {\n  position: relative;\n  display: inline-flex;\n  align-items: center;\n  gap: 10px;\n  width: 240px;\n  height: 64px;\n  padding: 0 12px;\n  border: 0.5px solid var(--dsw-alias-border-l2);\n  border-radius: var(--dsw-radius-lg);\n  background: var(--dsw-specific-input-major, transparent);\n  box-sizing: border-box;\n  text-align: left;\n}\n.paNative_FileCard_failed {\n  border-color: var(--dsw-alias-state-error-primary);\n}\n.paNative_FileCard_icon {\n  display: inline-flex;\n  flex: none;\n  align-items: center;\n  justify-content: center;\n  width: 28px;\n  height: 28px;\n}\n.paNative_FileCard_spinner {\n  width: 20px;\n  height: 20px;\n  border: 2px solid currentColor;\n  border-top-color: transparent;\n  border-radius: 50%;\n  corner-shape: round;\n  animation: paNative_FileCard_file-card-spin 0.8s linear infinite;\n}\n@keyframes paNative_FileCard_file-card-spin {\n  to {\n    transform: rotate(360deg);\n  }\n}\n.paNative_FileCard_body {\n  display: flex;\n  flex: 1;\n  flex-direction: column;\n  min-width: 0;\n  padding: 8px 0;\n}\n.paNative_FileCard_retry {\n  padding: 0;\n  border: 0;\n  background: transparent;\n  color: inherit;\n  font: inherit;\n  text-align: left;\n  cursor: pointer;\n}\n.paNative_FileCard_name {\n  overflow: hidden;\n  white-space: nowrap;\n  text-overflow: ellipsis;\n  color: var(--dsw-alias-label-primary);\n  font-size: 14px;\n  font-weight: 500;\n  line-height: 22px;\n}\n.paNative_FileCard_meta {\n  overflow: hidden;\n  white-space: nowrap;\n  text-overflow: ellipsis;\n  color: var(--dsw-alias-label-tertiary);\n  font-size: 12px;\n  line-height: 15px;\n}\n.paNative_FileCard_metaFailed {\n  color: var(--dsw-alias-state-error-primary);\n}\n.paNative_FileCard_remove {\n  position: absolute;\n  top: 6px;\n  right: 6px;\n  display: inline-flex;\n  align-items: center;\n  justify-content: center;\n  width: 18px;\n  height: 18px;\n  padding: 0;\n  border: none;\n  border-radius: 50%;\n  corner-shape: round;\n  background: var(--dsw-alias-button-contrast-fill);\n  color: var(--dsw-alias-label-primary-inverted);\n  opacity: 0;\n  cursor: pointer;\n  transition: opacity 0.2s ease-in-out;\n}\n.paNative_FileCard_remove:focus-visible {\n  opacity: 1;\n}\n@media (hover: hover) {\n  .paNative_FileCard_card:hover .paNative_FileCard_remove {\n    opacity: 1;\n  }\n}\n@media (hover: none), (pointer: coarse) {\n  .paNative_FileCard_remove {\n    opacity: 1;\n  }\n}\n@media (prefers-reduced-motion: reduce) {\n  .paNative_FileCard_remove {\n    transition: none;\n  }\n}\n.paNative_FileCard_card:focus-within .paNative_FileCard_name {\n  padding-right: 18px;\n}\n@media (hover: hover) {\n  .paNative_FileCard_card:hover .paNative_FileCard_name {\n    padding-right: 18px;\n  }\n}\n.paNative_FileCard_removeFailed {\n  background: var(--dsw-alias-state-error-primary);\n  color: var(--dsw-alias-label-on-color);\n  opacity: 1;\n}\n.paNative_FileCard_progressTrack {\n  position: absolute;\n  right: 12px;\n  bottom: 5px;\n  left: 12px;\n  overflow: hidden;\n  height: 2px;\n  border-radius: 1px;\n  background: var(--dsw-specific-file-upload-track);\n}\n.paNative_FileCard_progressBar {\n  display: block;\n  width: 35%;\n  height: 100%;\n  border-radius: inherit;\n  background: var(--dsw-alias-brand-primary);\n  animation: paNative_FileCard_file-card-progress 1.2s ease-in-out infinite alternate;\n}\n.paNative_FileCard_progressBar[style] {\n  animation: none;\n}\n@keyframes paNative_FileCard_file-card-progress {\n  from {\n    transform: translateX(-70%);\n  }\n  to {\n    transform: translateX(220%);\n  }\n}\n@media (hover: none), (pointer: coarse) {\n  .paNative_FileCard_remove {\n    opacity: 1;\n  }\n}\n\n/* plugins/pa-desktop-ui/vendor/dsh-composer/attachment/client/ComposerAttachments.module.css */\n.paNative_ComposerAttachments_rail {\n  min-width: 0;\n  padding: 2px 10px 0;\n  margin-bottom: -6px;\n}\n.paNative_ComposerAttachments_imageItem {\n  position: relative;\n  width: 64px;\n  height: 64px;\n}\n.paNative_ComposerAttachments_thumbnail {\n  width: 64px;\n  height: 64px;\n  padding: 0;\n  overflow: hidden;\n  border: 0.5px solid var(--dsw-alias-border-l2-darkmode-thin);\n  border-radius: var(--dsw-radius-xl);\n  background: var(--dsw-alias-interactive-bg-hover);\n  cursor: zoom-in;\n}\n.paNative_ComposerAttachments_thumbnail img {\n  display: block;\n  width: 100%;\n  height: 100%;\n  object-fit: cover;\n}\n.paNative_ComposerAttachments_thumbnailFailed {\n  border-color: var(--dsw-alias-state-error-primary);\n  cursor: pointer;\n}\n.paNative_ComposerAttachments_thumbnailFailed img {\n  opacity: 0.4;\n}\n.paNative_ComposerAttachments_thumbnailRefused {\n  cursor: default;\n}\n.paNative_ComposerAttachments_failureGlyph {\n  position: absolute;\n  inset: 0;\n  display: grid;\n  place-items: center;\n  color: var(--dsw-alias-state-error-primary);\n}\n.paNative_ComposerAttachments_progressTrack {\n  position: absolute;\n  right: 8px;\n  bottom: 6px;\n  left: 8px;\n  overflow: hidden;\n  height: 2px;\n  border-radius: 1px;\n  background: var(--dsw-specific-file-upload-track);\n  pointer-events: none;\n}\n.paNative_ComposerAttachments_progressBar {\n  display: block;\n  width: 35%;\n  height: 100%;\n  border-radius: inherit;\n  background: var(--dsw-alias-brand-primary);\n  animation: paNative_ComposerAttachments_image-upload-progress 1.2s ease-in-out infinite alternate;\n}\n.paNative_ComposerAttachments_progressBar[style] {\n  animation: none;\n}\n@keyframes paNative_ComposerAttachments_image-upload-progress {\n  from {\n    transform: translateX(-70%);\n  }\n  to {\n    transform: translateX(220%);\n  }\n}\n.paNative_ComposerAttachments_remove {\n  position: absolute;\n  top: 4px;\n  right: 4px;\n  z-index: 1;\n  display: grid;\n  place-items: center;\n  width: 18px;\n  height: 18px;\n  padding: 0;\n  border: none;\n  border-radius: 50%;\n  corner-shape: round;\n  background: var(--dsw-alias-button-contrast-fill);\n  color: var(--dsw-alias-label-primary-inverted);\n  cursor: pointer;\n  opacity: 0;\n  transition: opacity 0.2s ease-in-out;\n}\n.paNative_ComposerAttachments_remove:focus-visible {\n  opacity: 1;\n}\n@media (hover: hover) {\n  .paNative_ComposerAttachments_imageItem:hover .paNative_ComposerAttachments_remove {\n    opacity: 1;\n  }\n}\n@media (hover: none), (pointer: coarse) {\n  .paNative_ComposerAttachments_remove {\n    opacity: 1;\n  }\n}\n@media (prefers-reduced-motion: reduce) {\n  .paNative_ComposerAttachments_remove {\n    transition: none;\n  }\n  .paNative_ComposerAttachments_progressBar {\n    animation: none;\n  }\n}\n\n/* plugins/pa-desktop-ui/vendor/dsh-composer/attachment/MessageFile.module.css */\n.paNative_MessageFile_fileCard {\n  display: inline-flex;\n  flex: 0 0 240px;\n  align-items: center;\n  gap: 10px;\n  width: 240px;\n  min-height: 64px;\n  padding: 8px 12px;\n  border: 0.5px solid var(--dsw-alias-border-l2);\n  border-radius: var(--dsw-radius-lg);\n  background: var(--dsw-specific-input-major, transparent);\n  box-sizing: border-box;\n}\n.paNative_MessageFile_fileIcon {\n  flex: none;\n  width: 28px;\n  height: 28px;\n}\n.paNative_MessageFile_fileContent {\n  display: flex;\n  flex: 1;\n  flex-direction: column;\n  min-width: 0;\n}\n.paNative_MessageFile_fileName {\n  overflow: hidden;\n  white-space: nowrap;\n  text-overflow: ellipsis;\n  color: var(--dsw-alias-label-primary);\n  font-size: 14px;\n  font-weight: 500;\n  line-height: 22px;\n}\n.paNative_MessageFile_fileMeta {\n  overflow: hidden;\n  white-space: nowrap;\n  text-overflow: ellipsis;\n  color: var(--dsw-alias-label-tertiary);\n  font-size: 12px;\n  line-height: 15px;\n}\n.paNative_MessageFile_fileCard {\n  max-width: 100%;\n  text-align: left;\n  cursor: pointer;\n  font: inherit;\n  box-shadow: 0 2px 8px light-dark(#00000024, #00000060);\n}\n\n/* plugins/pa-desktop-ui/vendor/dsh-composer/attachment/MessageImage.module.css */\n.paNative_MessageImage_gallery {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 10px;\n  max-width: 100%;\n}\n.paNative_MessageImage_gallery[data-align=end] {\n  justify-content: flex-end;\n  align-self: flex-end;\n}\n.paNative_MessageImage_gallery[data-align=start] {\n  justify-content: flex-start;\n  align-self: flex-start;\n}\n.paNative_MessageImage_frame {\n  display: grid;\n  flex: 0 0 auto;\n  place-items: center;\n  min-width: 44px;\n  min-height: 44px;\n  padding: 0;\n  overflow: hidden;\n  border: 0.5px solid var(--dsw-alias-border-l2-darkmode-thin);\n  border-radius: var(--dsw-radius-xl);\n  background: var(--dsw-alias-interactive-bg-hover);\n  cursor: zoom-in;\n}\n.paNative_MessageImage_frame[data-variant=tile] {\n  width: 64px;\n  height: 64px;\n  min-width: 64px;\n  min-height: 64px;\n}\n.paNative_MessageImage_frame img {\n  display: block;\n  width: 100%;\n  height: 100%;\n  object-fit: cover;\n}\n.paNative_MessageImage_loading,\n.paNative_MessageImage_error {\n  color: var(--dsw-alias-label-tertiary);\n  font-size: 12px;\n  line-height: 18px;\n}\n.paNative_MessageImage_error {\n  max-width: 240px;\n  padding: 10px 12px;\n  border: 0.5px solid var(--dsw-alias-border-l2-darkmode-thin);\n  border-radius: var(--dsw-radius-md);\n  background: var(--dsw-alias-interactive-bg-hover-danger);\n  cursor: pointer;\n}\n.paNative_MessageImage_error[data-variant=tile] {\n  width: 64px;\n  height: 64px;\n  padding: 4px;\n  overflow: hidden;\n  border-radius: var(--dsw-radius-xl);\n}\n.paNative_MessageImage_frame[data-variant=thumbnail],\n.paNative_MessageImage_error[data-variant=thumbnail] {\n  box-sizing: border-box;\n  display: grid;\n  place-items: center;\n  width: 48px;\n  height: 48px;\n  min-width: 48px;\n  min-height: 48px;\n  padding: 2px;\n  overflow: hidden;\n  border-radius: var(--dsw-radius-lg);\n}\n.paNative_MessageImage_frame[data-variant=thumbnail] img {\n  object-fit: contain;\n}\n.paNative_MessageImage_spinner {\n  animation: paNative_MessageImage_spinner-rotate 0.9s linear infinite;\n}\n@keyframes paNative_MessageImage_spinner-rotate {\n  to {\n    transform: rotate(360deg);\n  }\n}\n@media (prefers-reduced-motion: reduce) {\n  .paNative_MessageImage_spinner {\n    animation: none;\n  }\n}\n.paNative_MessageImage_frame:focus-visible,\n.paNative_MessageImage_error:focus-visible {\n  outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));\n  outline-offset: 2px;\n}\n.paNative_MessageImage_frame {\n  box-shadow: 0 2px 8px light-dark(#00000024, #00000060);\n}\n" }; })();
    // END VENDORED DSH COMPOSER
    const markdownLabels = {
      code: { copyLabel: '复制代码', copiedLabel: '已复制', toolbarLabels: { codeLabel: '代码', wrapLabel: '自动换行', unwrapLabel: '取消换行' } },
      footnotes: '脚注',
    };
    // Escape literal currency/prose `$` so remark-math/KaTeX does not swallow
    // sentences between prices (e.g. `$30 ... $90`) into non-wrapping inline math.
    function sanitizeParagraphDollars(paragraph) {
      if (!paragraph.includes('$')) return paragraph;
      const tokens = [];
      let i = 0;
      while (i < paragraph.length) {
        const ch = paragraph[i];
        if (ch === '\\' && i + 1 < paragraph.length) {
          tokens.push({ kind: 'raw', text: paragraph.slice(i, i + 2) });
          i += 2;
          continue;
        }
        if (ch === '`') {
          let ticks = 1;
          while (paragraph[i + ticks] === '`') ticks++;
          const delim = '`'.repeat(ticks);
          const end = paragraph.indexOf(delim, i + ticks);
          if (end !== -1) {
            tokens.push({ kind: 'raw', text: paragraph.slice(i, end + ticks) });
            i = end + ticks;
            continue;
          }
          tokens.push({ kind: 'raw', text: delim });
          i += ticks;
          continue;
        }
        if (ch === '$' && paragraph[i + 1] === '$') {
          const end = paragraph.indexOf('$$', i + 2);
          if (end !== -1) {
            tokens.push({ kind: 'raw', text: paragraph.slice(i, end + 2) });
            i = end + 2;
            continue;
          }
          tokens.push({ kind: 'raw', text: '$$' });
          i += 2;
          continue;
        }
        if (ch === '$') {
          tokens.push({ kind: 'dollar', text: '$' });
          i += 1;
          continue;
        }
        let next = i + 1;
        while (next < paragraph.length && paragraph[next] !== '\\' && paragraph[next] !== '`' && paragraph[next] !== '$') next++;
        tokens.push({ kind: 'text', text: paragraph.slice(i, next) });
        i = next;
      }

      const dollarIndices = [];
      for (let t = 0; t < tokens.length; t++) {
        if (tokens[t].kind === 'dollar') dollarIndices.push(t);
      }
      if (dollarIndices.length < 2) return paragraph;

      const hasBareCjk = str => {
        const withoutText = str.replace(/\\text\s*\{[^{}]*\}/g, '');
        return /[\u3000-\u303F\u3400-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]/.test(withoutText);
      };

      const isValidMathSpan = (openIdx, closeIdx) => {
        const inner = tokens.slice(openIdx + 1, closeIdx).map(t => t.text).join('');
        if (!inner) return false;
        if (/^\s/.test(inner) || /\s$/.test(inner)) return false;
        const afterClose = tokens[closeIdx + 1]?.text ?? '';
        if (/^\d/.test(afterClose)) return false;
        if (hasBareCjk(inner) || inner.includes('\n')) return false;
        if (/^\d+(?:,\d{3})*(?:\.\d+)?(?:\s+[A-Za-z]{2,})/.test(inner) && !/[=<>^_\\+\-*/{}]/.test(inner)) return false;
        return true;
      };

      let d = 0;
      while (d < dollarIndices.length) {
        const openIdx = dollarIndices[d];
        if (d + 1 < dollarIndices.length && isValidMathSpan(openIdx, dollarIndices[d + 1])) {
          d += 2;
          continue;
        }
        tokens[openIdx].text = '\\$';
        d += 1;
      }
      return tokens.map(t => t.text).join('');
    }
    function escapeNonMathDollars(text) {
      if (typeof text !== 'string' || !text.includes('$')) return text;
      const lines = text.split('\n');
      const out = [];
      let fenceChar = '', fenceLen = 0;
      let inDisplayMath = false;
      let paraLines = [];

      const flushPara = () => {
        if (!paraLines.length) return;
        out.push(sanitizeParagraphDollars(paraLines.join('\n')));
        paraLines = [];
      };

      for (const line of lines) {
        if (fenceChar) {
          out.push(line);
          const closeMatch = line.match(/^ {0,3}(`{3,}|~{3,})[ \t]*$/);
          if (closeMatch && closeMatch[1][0] === fenceChar && closeMatch[1].length >= fenceLen) {
            fenceChar = '';
            fenceLen = 0;
          }
          continue;
        }
        if (inDisplayMath) {
          out.push(line);
          if (/^\s*\$\$\s*$/.test(line)) inDisplayMath = false;
          continue;
        }
        const openFence = line.match(/^ {0,3}(`{3,}|~{3,})/);
        if (openFence) {
          flushPara();
          fenceChar = openFence[1][0];
          fenceLen = openFence[1].length;
          out.push(line);
          continue;
        }
        if (/^\s*\$\$\s*$/.test(line)) {
          flushPara();
          inDisplayMath = true;
          out.push(line);
          continue;
        }
        if (/^[ \t]*$/.test(line)) {
          flushPara();
          out.push(line);
          continue;
        }
        paraLines.push(line);
      }
      flushPara();
      return out.join('\n');
    }
    // Phosphor regular SVG artwork and type palette migrated from archived Electron (MIT).
    function rasterMime(bytes) {
      const match = (signature, offset = 0) => signature.every((value, i) => bytes[i + offset] === value);
      if (match([137,80,78,71,13,10,26,10])) return 'image/png';
      if (match([255,216,255])) return 'image/jpeg';
      if (match([71,73,70,56,55,97]) || match([71,73,70,56,57,97])) return 'image/gif';
      if (match([82,73,70,70]) && match([87,69,66,80],8)) return 'image/webp';
      return null;
    }
    const IMAGE_EXT_BY_MIME = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };
    function normalizePastedFile(file, index = 0) {
      if (!file) return null;
      const hasName = typeof file.name === 'string' && file.name.trim() !== '';
      if (hasName) return file;
      const ext = IMAGE_EXT_BY_MIME[file.type] || 'bin';
      const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
      const name = file.type?.startsWith('image/') ? `pasted-image-${stamp}${index ? `-${index}` : ''}.${ext}` : `pasted-file-${stamp}${index ? `-${index}` : ''}.${ext}`;
      if (typeof File === 'function') {
        try { return new File([file], name, { type: file.type || 'application/octet-stream', lastModified: file.lastModified || Date.now() }); } catch {}
      }
      return Object.assign(file, { name });
    }
    function extractClipboardFiles(clipboardData) {
      const files = [];
      const directories = new Set();
      if (!clipboardData) return { files, directories };
      const items = clipboardData.items ? Array.from(clipboardData.items) : [];
      if (items.length) {
        let index = 0;
        for (const item of items) {
          if (item.kind !== 'file') continue;
          const file = typeof item.getAsFile === 'function' ? item.getAsFile() : null;
          const entry = typeof item.webkitGetAsEntry === 'function' ? item.webkitGetAsEntry() : null;
          if (entry?.isDirectory === true) {
            if (file) directories.add(file);
            else directories.add({ name: entry.name || 'directory' });
            continue;
          }
          const normalized = normalizePastedFile(file, index++);
          if (normalized) files.push(normalized);
        }
      } else if (clipboardData.files) {
        let index = 0;
        for (const file of Array.from(clipboardData.files)) {
          const normalized = normalizePastedFile(file, index++);
          if (normalized) files.push(normalized);
        }
      }
      return { files, directories };
    }
    // Presentation migrated from Electron MessageBubble / ComposerQuotePreview /
    // MessageMoreTrigger / DeliveryCaption and Flutter ChatBubble / TypingIndicator.
    const REACTION_EMOJIS = ['👍', '❤️', '😂', '🎉', '👀', '🙏'];
    const messageKey = message => String(message.message_id ?? message.seq);
    function groupReactions(reactions = []) {
      const groups = new Map();
      for (const { emoji, sender } of reactions) {
        if (!groups.has(emoji)) groups.set(emoji, new Set());
        groups.get(emoji).add(sender);
      }
      return [...groups].map(([emoji, senders]) => ({ emoji, senders: [...senders] }));
    }
    function QuoteMark() {
      return h('svg', { className: 'pa-quote-mark', viewBox: '0 0 20 16', fill: 'currentColor', 'aria-hidden': true },
        h('path', { d: 'M7.6 0.8C4.1 1.7 1.6 4.6 1.6 8.6V14.4C1.6 15.06 2.14 15.6 2.8 15.6H7.4C8.06 15.6 8.6 15.06 8.6 14.4V9.6C8.6 8.94 8.06 8.4 7.4 8.4H4.9C5.05 5.95 6.3 4.35 8.35 3.65L7.6 0.8ZM17.4 0.8C13.9 1.7 11.4 4.6 11.4 8.6V14.4C11.4 15.06 11.94 15.6 12.6 15.6H17.2C17.86 15.6 18.4 15.06 18.4 14.4V9.6C18.4 8.94 17.86 8.4 17.2 8.4H14.7C14.85 5.95 16.1 4.35 18.15 3.65L17.4 0.8Z' }));
    }
    function ComposerQuotePreview({ quote, onClear, disabled }) {
      if (!quote) return null;
      return h('div', { className: 'pa-composer-quote', role: 'region', 'aria-label': '引用消息' },
        h(QuoteMark), h('span', { title: quote.text }, quote.text),
        h('button', { type: 'button', disabled, onClick: onClear, 'aria-label': '取消引用' },
          h('svg', { viewBox: '0 0 256 256', width: 14, height: 14, fill: 'currentColor', 'aria-hidden': true }, h('path', { d: 'M205.66,194.34a8,8,0,0,1-11.32,11.32L128,139.31,61.66,205.66a8,8,0,0,1-11.32-11.32L116.69,128,50.34,61.66A8,8,0,0,1,61.66,50.34L128,116.69l66.34-66.35a8,8,0,0,1,11.32,11.32L139.31,128Z' }))));
    }
    function SentQuoteBlock({ quote, onJump }) {
      if (!quote?.text) return null;
      return h('button', { type: 'button', className: 'pa-sent-quote', title: `跳转到引用消息：${quote.text}`, onClick: () => onJump?.(quote.message_id) },
        h(QuoteMark), h('span', null, quote.text));
    }
    function MessageReactionsBar({ reactions = [], author, botName = '助手', onReact, busy }) {
      const groups = groupReactions(reactions);
      if (!groups.length) return null;
      return h('div', { className: 'pa-reactions', 'data-author': author, role: 'group', 'aria-label': '表情反馈' },
        groups.map(({ emoji, senders }) => h('button', { key: emoji, type: 'button', className: 'pa-reaction-pill',
          'aria-pressed': senders.includes('user'), disabled: busy || !onReact,
          title: `${senders.map(sender => sender === 'user' ? '我' : botName).join('、')} 回应了 ${emoji}`,
          onClick: () => onReact?.(emoji) }, emoji, senders.length > 1 && h('small', null, senders.length))));
    }
    const DELIVERY_LABELS = { sending: '发送中…', sent: '已发送', failed: '处理失败', unconfirmed: '发送结果待确认', read: '已读' };
    function DeliveryCaption({ state, active = true }) {
      const [shown, setShown] = useState(active);
      useEffect(() => {
        setShown(active);
        if (!active || state !== 'sent') return;
        const timer = setTimeout(() => setShown(false), 2000);
        return () => clearTimeout(timer);
      }, [state, active]);
      if (!DELIVERY_LABELS[state]) return null;
      return h('span', { className: 'pa-delivery', role: 'status', 'data-state': state, 'data-visible': shown || undefined, 'aria-hidden': !shown }, DELIVERY_LABELS[state]);
    }
    function TypingIndicator({ active = true }) {
      return active ? h('div', { className: 'pa-typing', role: 'status', 'aria-label': '对方正在输入' },
        h('span', { 'aria-hidden': true }, h('i'), h('i'), h('i'))) : null;
    }
    function MessageActions({ author, onQuote, onCopy, onReact, busy }) {
      const trigger = useRef(null), menu = useRef(null);
      const [open, setOpen] = useState(false);
      useEffect(() => {
        if (!open) return;
        const close = () => menu.current?.hidePopover();
        window.addEventListener('scroll', close, true);
        window.addEventListener('resize', close);
        return () => { window.removeEventListener('scroll', close, true); window.removeEventListener('resize', close); };
      }, [open]);
      const select = callback => { menu.current?.hidePopover(); trigger.current?.focus(); callback?.(); };
      return h('div', { className: 'pa-message-actions', 'data-author': author },
        h('button', { type: 'button', ref: trigger, 'aria-label': '更多消息操作', 'aria-haspopup': 'menu', 'aria-expanded': open,
          onClick: () => {
            if (open) { menu.current?.hidePopover(); return; }
            const rect = trigger.current.getBoundingClientRect();
            const popup = menu.current;
            popup.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - 220))}px`;
            popup.style.top = `${Math.max(8, Math.min(rect.bottom + 6, window.innerHeight - 104))}px`;
            popup.showPopover();
          } }, '⋯'),
        h('div', { ref: menu, popover: 'auto', className: 'pa-message-menu', role: 'menu', 'aria-label': '消息操作', onToggle: event => setOpen((event.newState ?? event.nativeEvent?.newState) === 'open') },
          h('div', { className: 'pa-emoji-picker', role: 'group', 'aria-label': '表情回复' },
            REACTION_EMOJIS.map(emoji => h('button', { key: emoji, type: 'button', disabled: busy || !onReact, title: !onReact ? '暂不支持表情回复' : emoji,
              'aria-label': `表情回复 ${emoji}`, onClick: () => select(() => onReact?.(emoji)) }, emoji))),
          h('div', { className: 'pa-message-menu-row' },
            h('button', { type: 'button', role: 'menuitem', disabled: !onQuote, onClick: () => select(onQuote) }, h(QuoteMark), '引用'),
            h('button', { type: 'button', role: 'menuitem', disabled: !onCopy, onClick: () => select(onCopy) }, '复制'))));
    }
    function MessageFeedback({ message, chatUI = {}, onQuote, onError, botName, children }) {
      const [busy, setBusy] = useState(false);
      const id = messageKey(message);
      // Controlled data only: persistence and authoritative updates belong to the caller.
      const reactions = chatUI.reactions?.[id] ?? message.reactions ?? [];
      const react = chatUI.onReact ? async emoji => {
        if (busy) return;
        setBusy(true);
        try { await chatUI.onReact({ message_id: id, emoji }); }
        catch { onError({ code: 'reaction_failed' }); }
        finally { setBusy(false); }
      } : undefined;
      const copy = message.text ? async () => {
        try { await navigator.clipboard.writeText(message.text); }
        catch { onError({ code: 'copy_failed' }); }
      } : undefined;
      return h('div', { className: 'pa-feedback' },
        children,
        h(MessageActions, { author: message.role, onQuote: message.text ? onQuote : undefined, onCopy: copy, onReact: react, busy }),
        h(MessageReactionsBar, { reactions, author: message.role, botName, onReact: react, busy }));
    }
    const LoadContext = createContext(null);
    const PANEL = 'personal-agent';
    const NS = 'personalAgent';
    function BotIcon({ size = 20 } = {}) {
      return h('svg', { viewBox: '0 0 256 256', width: size, height: size,
        fill: 'currentColor', 'aria-hidden': true },
        h('path', { d: "M197.58,129.06,146,110l-19-51.62a15.92,15.92,0,0,0-29.88,0L78,110l-51.62,19a15.92,15.92,0,0,0,0,29.88L78,178l19,51.62a15.92,15.92,0,0,0,29.88,0L146,178l51.62-19a15.92,15.92,0,0,0,0-29.88ZM137,164.22a8,8,0,0,0-4.74,4.74L112,223.85,91.78,169A8,8,0,0,0,87,164.22L32.15,144,87,123.78A8,8,0,0,0,91.78,119L112,64.15,132.22,119a8,8,0,0,0,4.74,4.74L191.85,144ZM144,40a8,8,0,0,1,8-8h16V16a8,8,0,0,1,16,0V32h16a8,8,0,0,1,0,16H184V64a8,8,0,0,1-16,0V48H152A8,8,0,0,1,144,40ZM248,88a8,8,0,0,1-8,8h-8v8a8,8,0,0,1-16,0V96h-8a8,8,0,0,1,0-16h8V72a8,8,0,0,1,16,0v8h8A8,8,0,0,1,248,88Z" }));
    }
    return {
      inject: ['slots', 'locale'],
      async apply(ctx) {
        const controller = new AbortController();
        ctx.effect(() => () => controller.abort());
        const response = await fetch('api/personal-agent/desktop-ui/identity', {
          credentials: 'same-origin', signal: controller.signal,
        });
        if (response.status === 404) return;
        if (!response.ok) throw new Error(`Personal Agent initialization failed: HTTP ${response.status}`);
        const identity = await response.json();
        if (identity.platform !== 'desktop') return;
        let { botName } = identity;
        ctx.effect(() => ctx.locale.register(NS, {
          zh: { description: '描述', customCommands: '自定义命令', memory: '记忆', activity: '活动', pause: '暂停', start: '启动', settings: '设置', profile: 'Bot资料', close: '关闭', panel: '我的{botName}', settingsNav: '{botName} 设置', settingsSubtitle: '配置与管理 {botName} 的专属选项', settingsEmpty: '设置项建设中，后续可在此集中管理。', retry: '重试' },
          en: { description: 'Description', customCommands: 'Custom commands', memory: 'Memory', activity: 'Activity', pause: 'Pause', start: 'Start', settings: 'Settings', profile: 'Bot profile', close: 'Close', panel: 'My {botName}', settingsNav: '{botName} Settings', settingsSubtitle: 'Configure preferences for {botName}', settingsEmpty: 'Settings are coming soon.', retry: 'Retry' },
        }));
        // Independent user-facing error registry. Never render arbitrary server messages.
        ctx.effect(() => ctx.locale.register('personalAgentErrors', {
          zh: { attachment_directory: '暂不支持文件夹，请选择文件', attachment_count: '最多添加 8 个附件', attachment_too_large: '每个附件不能超过 10MB', unknown: '遇到未知错误', network: '连接暂时中断，请重新加载', auth: '连接已失效，请重新加载', busy: '服务暂时不可用，请稍后重新加载',
            worker_not_leader: 'Dot 正在另一端运行，请稍后重新加载', FILE_NOT_STAGED: '附件已失效，请重新添加',
            reaction_failed: '表情保存失败，请重试', copy_failed: '复制失败，请重试', quote_unavailable: '暂不支持发送引用，请取消引用后发送', quote_not_loaded: '引用消息尚未加载',
            MODEL_DOES_NOT_SUPPORT_IMAGES: '当前模型不支持图片，请切换模型', unconfirmed: '这条消息的处理结果暂时无法确认',
            model_timeout: '模型响应超时，请稍后重试', rate_limited: '请求过于频繁，请稍后再试',
            model_unavailable: '模型服务暂时不可用，请稍后重试', foreground_failed: '消息处理失败，请重试',
            reload: '重新加载', loading: '正在加载对话' },
          en: { attachment_directory: 'Choose files instead of folders.', attachment_count: 'You can add up to 8 attachments.', attachment_too_large: 'Each attachment must be 10MB or smaller.', unknown: 'An unknown error occurred', network: 'Connection interrupted. Please reload.', auth: 'Connection expired. Please reload.', busy: 'Service unavailable. Please try again shortly.',
            worker_not_leader: 'Dot is running elsewhere. Please try again shortly.', FILE_NOT_STAGED: 'Please attach the file again.',
            reaction_failed: 'Could not save reaction. Please retry.', copy_failed: 'Could not copy. Please retry.', quote_unavailable: 'Quoted messages are unavailable. Remove the quote to send.', quote_not_loaded: 'Quoted message is not loaded.',
            MODEL_DOES_NOT_SUPPORT_IMAGES: 'Choose a model that supports images.', unconfirmed: 'The result of this message could not be confirmed.',
            model_timeout: 'The model timed out. Please try again.', rate_limited: 'Too many requests. Please try again shortly.',
            model_unavailable: 'Model service is temporarily unavailable. Please try again.', foreground_failed: 'Could not process the message. Please try again.',
            reload: 'Reload', loading: 'Loading conversation' },
        }));
        const errorText = ctx.locale.bind('personalAgentErrors');
        function errorKey(error) {
          if (['attachment_directory', 'attachment_count', 'attachment_too_large', 'reaction_failed', 'copy_failed', 'quote_unavailable', 'quote_not_loaded', 'network', 'auth', 'busy', 'worker_not_leader', 'FILE_NOT_STAGED', 'MODEL_DOES_NOT_SUPPORT_IMAGES', 'unconfirmed', 'model_timeout', 'rate_limited', 'model_unavailable', 'foreground_failed'].includes(error?.code)) return error.code;
          if (error?.status === 401 || error?.status === 403) return 'auth';
          if (error?.status === 429) return 'rate_limited';
          if (error?.status === 503) return 'busy';
          return 'unknown';
        }
        async function fetchUI(...args) {
          try { return await fetch(...args); }
          catch (error) { if (error.name !== 'AbortError') error.code = 'network'; throw error; }
        }
        async function attachmentBlob(file, signal) {
          const response = await fetchUI('api/personal-agent/request', { method: 'POST', credentials: 'same-origin', signal,
            headers: { 'content-type': 'application/json' }, body: JSON.stringify({ path: '/api/v1/attachments/' + file.id }) });
          if (!response.ok) throw Object.assign(new Error('Download failed'), { status: response.status });
          const bytes = new Uint8Array(await response.arrayBuffer());
          const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), n => n.toString(16).padStart(2, '0')).join('');
          if (bytes.length !== file.size || digest !== file.sha256) throw new Error('attachment_integrity_error');
          return new Blob([bytes], { type: rasterMime(bytes) || 'application/octet-stream' });
        }
        function MessageAttachment({ file, onError }) {
          const host = useRef(null);
          const [image, setImage] = useState(null);
          const isImage = ['image/png','image/jpeg','image/gif','image/webp'].includes(file.media_type);
          useEffect(() => {
            if (!isImage || !host.current) return;
            const abort = new AbortController(); let url;
            const observer = new IntersectionObserver(entries => {
              if (!entries.some(entry => entry.isIntersecting)) return;
              observer.disconnect();
              void attachmentBlob(file, abort.signal).then(blob => {
                if (abort.signal.aborted) return;
                if (!blob.type.startsWith('image/')) throw new Error('invalid_image');
                url = URL.createObjectURL(blob); setImage(url);
              }).catch(error => { if (!abort.signal.aborted) onError(error); });
            }, { rootMargin: '100px' });
            observer.observe(host.current);
            return () => { abort.abort(); observer.disconnect(); if (url) URL.revokeObjectURL(url); };
          }, [file.id, file.sha256]);
          async function download() {
            try {
              const blob = await attachmentBlob(file);
              const url = URL.createObjectURL(blob); const link = document.createElement('a');
              link.href = url; link.download = file.name; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
            } catch (error) { onError(error); }
          }
          return h('div', { ref: host, className: 'pa-message-attachment' },
            isImage ? h(nativeControls.MessageImage, {
              image: { preview: { url: image, name: file.name } }, variant: 'single',
              labels: nativeControls.messageImageLabels(attachmentText), getTriggerProps: () => ({}),
            }) : h(nativeControls.MessageFile, { file: { name: file.name, bytes: file.size }, onOpen: download }));
        }

        function ComposerNotice({ tone = 'memory', icon, text, action, busy = false, onAction, fading = false, noticeId }) {
          return h('div', {
            className: `pa-load-notice pa-${tone}-notice${fading ? ' pa-memory-notice-fading' : ''}`,
            role: tone === 'error' ? 'alert' : 'status',
            'data-memory-notice': noticeId,
          },
            h('span', { className: 'pa-notice-icon', 'aria-hidden': true }, icon),
            h('span', { className: 'pa-notice-text', title: text }, text),
            h('button', { type: 'button', className: 'pa-notice-action', disabled: busy, 'aria-busy': busy, onClick: onAction }, action));
        }
        function ErrorNotice({ error, onReload, loading = false }) {
          if (!error) return null;
          return h(ComposerNotice, { tone: 'error', text: errorText(errorKey(error)),
            action: errorText('reload'), busy: loading, onAction: onReload,
            // Phosphor fill/warning-circle-fill.svg (MIT; see licenses/).
            icon: h('svg', { viewBox: '0 0 256 256', width: 18, height: 18, fill: 'currentColor' },
              h('path', { d: 'M128,24A104,104,0,1,0,232,128,104.11,104.11,0,0,0,128,24Zm-8,56a8,8,0,0,1,16,0v56a8,8,0,0,1-16,0Zm8,104a12,12,0,1,1,12-12A12,12,0,0,1,128,184Z' })),
          });
        }
        function MemoryNotice({ notice, botName: currentBotName, fading = false, reverting = false, onRevert }) {
          if (!notice) return null;
          const subject = notice.scope === 'account' ? '用户' : (currentBotName || 'Dot');
          const summary = String(notice.summary || notice.key || '').trim();
          return h(ComposerNotice, {
            text: `${subject}的记忆：${summary}`, icon: h(IconDataOutlineRegular, { size: 18 }),
            action: reverting ? '撤回中…' : '撤回', busy: reverting, onAction: onRevert,
            fading, noticeId: notice.change_id,
          });
        }
        const t = ctx.locale.bind(NS);
        let refreshSidebar;
        let refreshSettingsSection;
        function syncName(name) {
          if (name === botName) return;
          botName = name;
          refreshSidebar?.();
          refreshSettingsSection?.();
        }
        const label = () => t('panel', { botName });
        const settingsLabel = () => t('settingsNav', { botName });
        async function api(path, body, signal) {
          const response = await fetchUI('api/personal-agent/request', {
            method: 'POST', credentials: 'same-origin', signal,
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ path, method: body === undefined ? 'GET' : 'POST', body }),
          });
          const value = await response.json();
          if (!response.ok) throw Object.assign(new Error('PA request failed'), { code: value.error, status: response.status });
          return value;
        }
        async function connect() {
          const response = await fetchUI('api/personal-agent/desktop-ui/session', { method: 'POST', credentials: 'same-origin', signal: controller.signal });
          const value = await response.json();
          if (!response.ok) throw Object.assign(new Error('PA session unavailable'), { code: value.error, status: response.status });
          return value;
        }
        function PublicViews({ sessionId, renderFactorySlot }) {
          const [state, setState] = useState({ messages: [], loaded: false });
          const { setError, error, setQuote, setNavigation, setMemoryNotice, chatUI = {} } = useContext(LoadContext);
          const transcript = useRef(null);
          const seenMemoryChanges = useRef(new Set());
          const followLatest = useRef(true);
          const latestSequence = useRef(undefined);
          const jumpLatest = useRef(null);
          const hydratedRef = useRef(false);
          const knownSeqsRef = useRef(new Set());
          const freshSeqsRef = useRef(new Set());
          useEffect(() => {
            const content = transcript.current;
            const scroller = content?.parentElement;
            if (!scroller) return;
            const follow = () => { if (followLatest.current) scroller.scrollTop = scroller.scrollHeight; };
            const onScroll = () => {
              const distance = scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop;
              followLatest.current = distance < 64;
              setNavigation?.(previous => ({ ...previous, visible: distance > 120, unread: distance < 64 ? false : previous.unread, jump: () => jumpLatest.current() }));
            };
            jumpLatest.current = () => {
              followLatest.current = true;
              follow();
              setNavigation?.({ visible: false, unread: false });
            };
            const onSubmit = () => jumpLatest.current();
            const observer = new ResizeObserver(() => { follow(); onScroll(); });
            observer.observe(content);
            observer.observe(scroller);
            scroller.addEventListener('scroll', onScroll);
            window.addEventListener('pa-message', onSubmit);
            follow();
            return () => { observer.disconnect(); scroller.removeEventListener('scroll', onScroll); window.removeEventListener('pa-message', onSubmit); };
          }, []);
          useEffect(() => {
            const sequence = state.messages.at(-1)?.seq;
            if (latestSequence.current !== undefined && sequence !== latestSequence.current && !followLatest.current) {
              setNavigation?.(previous => ({ ...previous, unread: true }));
            }
            latestSequence.current = sequence;
            if (followLatest.current && transcript.current) {
              const scroller = transcript.current.parentElement;
              scroller.scrollTop = scroller.scrollHeight;
            }
          }, [state.messages.at(-1)?.seq, state.typing?.active]);
          useEffect(() => {
            const abort = new AbortController();
            let refreshing = false, again = false;
            const refresh = async () => {
              if (refreshing) { again = true; return; }
              refreshing = true;
              try {
                do {
                  again = false;
                  const result = await api('/api/v1/chat/messages', undefined, abort.signal);
                  const mapReceipt = s => s === 'failed' || s === 'unconfirmed' ? s : undefined;
                  const history = { messages: result.items.map(message => ({ ...message, text: message.content, ...(message.delivery_state ? {} : { delivery_state: mapReceipt(message.receipt_state) }) })) };
                  const latest = history.messages.findLast(message => message.role === 'user');
                  const receipt = latest ? await api(`/api/v1/chat/submissions/${encodeURIComponent(latest.event_id)}`, undefined, abort.signal) : null;
                  if (!abort.signal.aborted) {
                    setState(previous => {
                      const first = history.messages[0]?.seq;
                      const index = previous.messages.findIndex(message => message.seq === first);
                      const older = index > 0 ? previous.messages.slice(0, index) : [];
                      const merged = [...older, ...history.messages];
                      if (!hydratedRef.current) {
                        for (const item of merged) knownSeqsRef.current.add(item.seq);
                        hydratedRef.current = true;
                      } else {
                        for (const item of merged) {
                          if (!knownSeqsRef.current.has(item.seq)) {
                            knownSeqsRef.current.add(item.seq);
                            freshSeqsRef.current.add(item.seq);
                          }
                        }
                        if (freshSeqsRef.current.size > 24) {
                          const keep = Array.from(freshSeqsRef.current).slice(-16);
                          freshSeqsRef.current = new Set(keep);
                        }
                      }
                      return { ...history, loaded: true, messages: merged, older_cursor: older.length ? previous.older_cursor : history.older_cursor, typing: { active: receipt && ['pending', 'running'].includes(receipt.status) } };
                    });
                    setError(null);
                  }
                } while (again && !abort.signal.aborted);
              } catch (err) { if (!abort.signal.aborted) setError(err); }
              finally { refreshing = false; }
            };
            let events, reconnectTimer, errorTimer;
            const clearErrorTimer = () => { clearTimeout(errorTimer); errorTimer = undefined; };
            const connectStream = () => {
              if (abort.signal.aborted) return;
              clearTimeout(reconnectTimer);
              events?.close();
              const next = new EventSource('api/personal-agent/stream?after=latest');
              events = next;
              next.onmessage = refresh;
              next.onopen = () => {
                clearErrorTimer();
                window.dispatchEvent(new CustomEvent('pa-bot-state', { detail: { type: 'connected' } }));
                void refresh();
              };
              for (const type of ['message.accepted', 'message.published', 'message.reaction', 'run.failed', 'run.completed_quietly']) next.addEventListener(type, refresh);
              next.addEventListener('bot.state_changed', event => {
                try {
                  const data = JSON.parse(event.data);
                  if (data && typeof data === 'object') {
                    window.dispatchEvent(new CustomEvent('pa-bot-state', { detail: { type: 'state', state: data } }));
                  }
                } catch {}
              });
              next.addEventListener('activity.updated', event => {
                try {
                  const data = JSON.parse(event.data);
                  if (data && typeof data === 'object') {
                    window.dispatchEvent(new CustomEvent('pa-activity-updated', { detail: data }));
                  }
                } catch {}
              });
              next.addEventListener('typing', event => {
                try {
                  const data = JSON.parse(event.data);
                  setState(previous => ({ ...previous, typing: { active: Boolean(data?.active) } }));
                } catch {}
              });
              next.addEventListener('memory.changed', event => {
                try {
                  const data = JSON.parse(event.data);
                  if (!data?.change_id || seenMemoryChanges.current.has(data.change_id)) return;
                  const ts = Date.parse(data.changed_at ?? '');
                  if (Number.isFinite(ts) && Date.now() - ts > 15_000) return;
                  seenMemoryChanges.current.add(data.change_id);
                  setMemoryNotice?.(data);
                } catch {}
              });
              next.addEventListener('memory.reverted', event => {
                try {
                  const data = JSON.parse(event.data);
                  if (data?.change_id) {
                    setMemoryNotice?.(current => (current?.change_id === data.change_id ? null : current));
                  }
                } catch {}
              });
              next.onerror = () => {
                if (abort.signal.aborted) return;
                if (!errorTimer) {
                  errorTimer = setTimeout(() => {
                    errorTimer = undefined;
                    if (!abort.signal.aborted && events?.readyState !== 1) {
                      setError({ code: 'network' });
                      window.dispatchEvent(new CustomEvent('pa-bot-state', { detail: { type: 'stale' } }));
                    }
                  }, 2000);
                }
                if (next.readyState === 2) {
                  next.close();
                  reconnectTimer = setTimeout(connectStream, 2000);
                }
              };
            };
            const onMessage = () => {
              if (!events || events.readyState === 2) connectStream();
              void refresh();
            };
            connectStream();
            window.addEventListener('pa-message', onMessage);
            void refresh();
            return () => { abort.abort(); clearErrorTimer(); clearTimeout(reconnectTimer); events?.close(); window.removeEventListener('pa-message', onMessage); };
          }, []);
          function jumpToMessage(id) {
            const target = Array.from(transcript.current?.querySelectorAll('[data-message-id]') ?? []).find(node => node.dataset.messageId === String(id));
            if (target) {
              followLatest.current = false;
              const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
              target.scrollIntoView({ block: 'center', behavior: reduced ? 'instant' : 'smooth' });
              const bubble = target.querySelector('.pa-message-bubble') ?? target.querySelector('.pa-attachment');
              if (bubble) {
                bubble.focus({ preventScroll: true });
                const accent = getComputedStyle(bubble).getPropertyValue('--dsw-alias-state-business-primary').trim() || '#4d6bfe';
                bubble.getAnimations().forEach(animation => animation.cancel());
                const ring = `0 0 0 2px ${accent}`;
                const clear = '0 0 0 2px transparent';
                bubble.animate(reduced ? [{ boxShadow: ring }, { boxShadow: ring }] : [
                  { boxShadow: clear }, { boxShadow: ring }, { boxShadow: clear },
                  { boxShadow: ring }, { boxShadow: clear },
                ], { duration: 1500, easing: 'ease-in-out' });
              }
            } else if (chatUI.onJumpToMessage) {
              Promise.resolve().then(() => chatUI.onJumpToMessage(String(id))).catch(() => setError({ code: 'quote_not_loaded' }));
            } else setError({ code: 'quote_not_loaded' });
          }
          // Keep the transcript beneath the preserved fading composer seat.
          return h('div', { ref: transcript, style: { flex: '1 0 auto', minWidth: 0, boxSizing: 'border-box', padding: 'var(--pa-header-height, 160px) var(--dsh-composer-side-clearance) 0', width: '100%' } },
            h('div', { style: { width: '100%', maxWidth: 'var(--dsh-composer-card-max-width)', margin: '0 auto' } },
            !state.loaded && !error && h(ConversationSkeleton),
            state.messages.map(message => {
              const isUser = message.role === 'user';
              const enterMode = freshSeqsRef.current.has(message.seq) ? (isUser ? 'send' : 'recv') : undefined;
              // Match the archived Electron MessageBubble: attachments above a separate text bubble.
              return h('div', { key: message.seq, className: 'pa-chat-entry', 'data-message-id': messageKey(message), 'data-author': isUser ? 'user' : 'assistant', 'data-enter': enterMode, tabIndex: -1, style: { display: 'grid', minWidth: 0, justifyItems: isUser ? 'end' : 'start' } },
                h('div', { className: 'pa-message-group', role: 'group', 'aria-label': isUser ? '我方消息' : '助手消息', style: {
                  display: 'grid', justifyItems: isUser ? 'end' : 'start', gap: 6, minWidth: 0,
                  maxWidth: isUser ? 'min(78%, 560px)' : 'min(80%, 680px)', overflowWrap: 'anywhere',
                } },
                  h(SentQuoteBlock, { quote: message.quote, onJump: jumpToMessage }),
                  message.text && message.attachments?.map(file => h(MessageAttachment, { key: file.id, file, onError: setError })),
                  h(MessageFeedback, { message, chatUI, botName, onError: setError, onQuote: () => setQuote?.({ message_id: messageKey(message), role: message.role, text: message.text.trim().slice(0, 600) }) },
                  !message.text && message.attachments?.map(file => h(MessageAttachment, { key: file.id, file, onError: setError })),
                  message.text && h('div', { className: 'pa-message-bubble', tabIndex: -1, dir: 'auto', style: {
                    boxSizing: 'border-box', minWidth: 0, maxWidth: '100%',
                    padding: isUser ? '10px 15px' : '12px 16px', borderRadius: isUser ? 18 : 20,
                    background: isUser ? 'var(--pa-user-bubble-bg, light-dark(#171717, #e6e8ec))' : 'light-dark(#ffffff, #1b1b1b)',
                    color: isUser ? 'var(--pa-user-bubble-fg, light-dark(#ffffff, #101216))' : 'light-dark(#1b2028, #ffffff)',
                    boxShadow: '0 2px 8px light-dark(#00000024, #00000060)',
                    fontSize: 14, lineHeight: 1.6, fontWeight: 400, textAlign: 'start',
                    whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', lineBreak: 'strict',
                  } }, isUser ? message.text : h('div', { className: 'pa-message-markdown' },
                    h(MarkdownText, { text: escapeNonMathDollars(message.text), labels: markdownLabels }))))),
                isUser && h(DeliveryCaption, { state: chatUI.receipts?.[message.event_id] ?? message.delivery_state }));
            }),
            h(TypingIndicator, { active: chatUI.typing?.active ?? state.typing?.active })));
        }
        const nativeText = dictionary => (key, values = {}) => String(dictionary[key] ?? key).replace(/\{(\w+)\}/g, (_, name) => values[name] ?? '');
        const attachmentText = nativeText({
          'attachment.pending': '待发送附件',
          'attachment.scrollLeft': '向左滚动附件',
          'attachment.scrollRight': '向右滚动附件',
          'attachment.dropTitle': '文件或图片拖动到此处即可添加',
          'attachment.dropDesc': '附件限制：最多 {count} 个，每个 {size}',
          'attachment.dropBlocked': '当前无法添加文件或图片',
          'attachment.directoryDesktopOnly': '只有桌面端支持添加文件夹，浏览器里请添加单个文件',
          'attachment.pathUnavailable': '无法获取文件夹路径，请重新拖入',
          'attachment.pathUnsupported': '路径含有无法引用的字符，请改名后再试',
          'image.pending': '待发送图片',
          'image.openOriginal': '查看原图',
          'image.openOriginalLabel': '{label}，点击查看原图',
          'image.remove': '移除图片 {name}',
          'image.original': '原图',
          'image.label': '图片',
          'image.loadFailed': '图片加载失败，点击重试',
          'image.loading': '图片加载中…',
          'image.preview': '原图预览',
          'image.closePreview': '关闭原图预览',
          'image.unsupportedType': '仅支持 PNG、JPG、WebP、GIF 格式的图片',
          'image.tooMany': '一条消息最多添加 {count} 张图片',
          'image.fileTooLarge': '单张图片不能超过 {size}',
          'image.totalTooLarge': '图片总大小超过 {size}，请移除部分图片',
          'image.tooManyPixels': '图片分辨率过大，请压缩后重试',
          'image.dimensionTooLarge': '图片宽高不能超过 {size}px，请缩小后重试',
          'image.modelUnsupported': '当前模型不支持图片，请切换支持图片的模型',
          'image.sendFailed': '图片发送失败（{reason}），请重新添加图片后再试',
          'file.pending': '待发送文件',
          'file.remove': '移除文件 {name}',
          'file.uploading': '上传中…',
          'file.uploadFailed': '上传失败，点击重试',
          'file.retry': '重试上传 {name}',
          'file.stillUploading': '文件还在上传，请等待上传完成后发送',
          'file.sessionUnavailable': '会话不可用，无法上传文件',
          'file.notStaged': '文件尚未上传成功，请重新添加后再试',
          'file.label': '文件',
        });
        const permissionCatalog = { value: { options: [
          { value: 'read-only', name: 'read-only', description: '仅允许查看，拦截需要写入或执行高风险操作的请求。' },
          { value: 'workspace-write', name: 'workspace-write', description: '使用 PA 审批策略，高风险操作需要确认。' },
          { value: 'danger-full-access', name: 'danger-full-access', description: '允许高风险操作直接执行。' },
        ] } };
        function PermissionControl({ locked, setError, openSignal }) {
          const [selection, setSelection] = useState(undefined);
          useEffect(() => {
            const abort = new AbortController();
            const load = () => api('/api/v1/permission', undefined, abort.signal).then(value => {
              if (!abort.signal.aborted) setSelection({ currentValue: value.mode });
            }).catch(error => { if (!abort.signal.aborted) setError(error); });
            void load(); window.addEventListener('focus', load);
            return () => { abort.abort(); window.removeEventListener('focus', load); };
          }, []);
          return h(nativeControls.PermissionSelect, {
            locked, openSignal, useProjection: () => selection, usePermissionCatalog: select => select(permissionCatalog),
            t: nativeText(nativeControls.permissionZh),
            select: async mode => {
              try { const value = await api('/api/v1/permission', { mode }); setSelection({ currentValue: value.mode }); return true; }
              catch (error) { setError(error); return false; }
            },
          });
        }
        function ModelControl({ locked, openSignal }) {
          const directory = useRef(null);
          if (!directory.current) {
            let snapshot = { current: null, routable: null, groups: [], failures: [], status: 'idle', pending: null, error: null };
            const listeners = new Set();
            const update = patch => { snapshot = { ...snapshot, ...patch }; for (const fn of listeners) fn(); };
            const load = async () => {
              if (snapshot.status === 'loading' || snapshot.status === 'selecting') return;
              update({ status: 'loading', error: null });
              try {
                const value = await api('/api/v1/model');
                update({ ...value, routable: value.groups.some(group => group.id === value.current?.provider && group.models.some(model => model.id === value.current?.model)), status: 'ready' });
              } catch (error) { update({ status: 'error', error: '模型目录加载失败，请重试。' }); }
            };
            directory.current = {
              getSnapshot: () => snapshot, subscribe: fn => { listeners.add(fn); return () => listeners.delete(fn); }, load,
              select: async selection => {
                update({ status: 'selecting', pending: selection, error: null });
                try {
                  const value = await api('/api/v1/model', selection);
                  update({ current: value.current, routable: true, status: 'ready', pending: null });
                  return { ok: true };
                } catch (error) {
                  const message = error.code === 'model_busy' ? '当前对话正在处理，请结束后再切换。' : '模型切换失败，请重试。';
                  update({ status: 'error', pending: null, error: message });
                  return { ok: false, error: { code: error.code ?? 'model_selection_failed', message } };
                }
              },
            };
          }
          useEffect(() => {
            const refresh = () => { void directory.current.load(); };
            const onBus = event => { if (event?.detail?.type === 'connected') refresh(); };
            refresh();
            window.addEventListener('focus', refresh);
            window.addEventListener('pa-bot-state', onBus);
            return () => {
              window.removeEventListener('focus', refresh);
              window.removeEventListener('pa-bot-state', onBus);
            };
          }, []);
          return h(nativeControls.ModelSelect, { locked, openSignal, available: true, directory: directory.current,
            load: directory.current.load, select: directory.current.select,
            t: nativeText(nativeControls.modelZh), resolveText: value => ctx.locale.resolveText(value),
            renderSlot: (_name, _props, options) => options?.fallback ?? null,
          });
        }
        function InputComposer({ disabled, paused = false, setError }) {
          const { quote, setQuote, setReceipt, dropTarget, chatUI = {} } = useContext(LoadContext) ?? {};
          const [text, setText] = useState('');
          const [files, setFiles] = useState([]);
          const [busy, setBusy] = useState(false);
          const draft = useRef(null);
          const input = useRef(null);
          const editor = useRef(null);
          const extensions = useRef(null);
          const [extensionsOpen, setExtensionsOpen] = useState(false);
          const [permissionOpen, setPermissionOpen] = useState(0);
          const [modelOpen, setModelOpen] = useState(0);
          const uploadLock = useRef(false);
          const previewUrls = useRef(new Set());
          useEffect(() => () => { for (const url of previewUrls.current) URL.revokeObjectURL(url); }, []);
          const removeFile = id => setFiles(current => {
            const file = current.find(item => item.id === id);
            if (file?.previewUrl) { URL.revokeObjectURL(file.previewUrl); previewUrls.current.delete(file.previewUrl); }
            return current.filter(item => item.id !== id);
          });
          const uploadFile = async item => {
            setFiles(current => current.map(file => file.id === item.id ? { ...file, status: 'uploading' } : file));
            try {
              const base64 = await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result).split(',')[1]); reader.onerror = () => reject(reader.error); reader.readAsDataURL(item.file); });
              const uploaded = await api('/api/v1/attachments', { name: item.file.name, media_type: item.file.type || 'application/octet-stream', base64 });
              setFiles(current => current.map(file => file.id === item.id ? { ...file, status: 'ready', uploaded } : file));
            } catch (error) {
              setFiles(current => current.map(file => file.id === item.id ? { ...file, status: 'error' } : file));
              setError(error);
            }
          };
          const addFiles = async (incoming, directories = new Set()) => {
            if (disabled || busy || uploadLock.current) return;
            if (directories.size || files.length + incoming.length > 8 || incoming.some(file => file.size > 10 * 1024 * 1024)) {
              setError({ code: directories.size ? 'attachment_directory' : files.length + incoming.length > 8 ? 'attachment_count' : 'attachment_too_large' }); return;
            }
            uploadLock.current = true; setBusy(true); setError(null); setExtensionsOpen(false);
            const added = incoming.map(file => {
              const image = ['image/png','image/jpeg','image/webp','image/gif'].includes(file.type);
              const previewUrl = image ? URL.createObjectURL(file) : undefined;
              if (previewUrl) previewUrls.current.add(previewUrl);
              return { id: crypto.randomUUID(), file, kind: image ? 'image' : 'file', previewUrl, status: 'uploading' };
            });
            setFiles(current => [...current, ...added]);
            try { for (const item of added) await uploadFile(item); }
            finally { uploadLock.current = false; setBusy(false); }
          };
          const retryFile = async id => {
            if (busy || disabled || uploadLock.current) return;
            const item = files.find(file => file.id === id); if (!item) return;
            uploadLock.current = true; setBusy(true);
            try { await uploadFile(item); } finally { uploadLock.current = false; setBusy(false); }
          };

          useEffect(() => {
            if (!extensionsOpen) return;
            const dismiss = event => { if (!extensions.current?.contains(event.target) && !event.target.closest?.('.pa-native-add')) setExtensionsOpen(false); };
            const escape = event => { if (event.key === 'Escape') { event.preventDefault(); setExtensionsOpen(false); editor.current?.focus(); } };
            window.addEventListener('pointerdown', dismiss);
            window.addEventListener('keydown', escape);
            return () => { window.removeEventListener('pointerdown', dismiss); window.removeEventListener('keydown', escape); };
          }, [extensionsOpen]);
          useEffect(() => {
            if (!editor.current) return;
            editor.current.style.height = '0px';
            editor.current.style.height = `${Math.max(36, editor.current.scrollHeight)}px`;
          }, [text]);
          const handlePaste = event => {
            if (disabled || paused || busy || uploadLock.current) return;
            const { files: pastedFiles, directories } = extractClipboardFiles(event.clipboardData);
            if (!pastedFiles.length && !directories.size) return;
            event.preventDefault();
            void addFiles(pastedFiles, directories);
          };
          const handlePasteRef = useRef(handlePaste);
          handlePasteRef.current = handlePaste;
          useEffect(() => {
            const onWindowPaste = event => {
              const target = event.target;
              if (target === editor.current) return;
              if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
              if (typeof document !== 'undefined' && document.querySelector?.('dialog[open]')) return;
              const { files: pastedFiles, directories } = extractClipboardFiles(event.clipboardData);
              if (!pastedFiles.length && !directories.size) return;
              handlePasteRef.current(event);
              editor.current?.focus?.();
            };
            window.addEventListener?.('paste', onWindowPaste);
            return () => window.removeEventListener?.('paste', onWindowPaste);
          }, []);
          const submit = async event => {
            event?.preventDefault();
            if (busy || disabled || (!text.trim() && !files.length) || files.some(file => file.status !== 'ready')) return;
            if (quote && !chatUI.onSend) { setError({ code: 'quote_unavailable' }); return; }
            setBusy(true); setError(null);
            try {
              // Keep one id across an ambiguous network result. Never auto-resubmit.
              const signature = JSON.stringify([text, files.map(file => file.uploaded.id), quote ?? null]);
              if (draft.current?.signature !== signature) draft.current = { signature, id: crypto.randomUUID() };
              const payload = { content: text, client_message_id: draft.current.id, attachment_ids: files.map(file => file.uploaded.id), ...(quote ? { quote } : {}) };
              if (chatUI.onSend) await chatUI.onSend(payload);
              else await api('/api/v1/chat/messages', payload);
              setReceipt?.(draft.current.id, 'sent'); setQuote?.(null);
              for (const url of previewUrls.current) URL.revokeObjectURL(url); previewUrls.current.clear();
              setText(''); setFiles([]); draft.current = null; window.dispatchEvent(new Event('pa-message'));
            } catch (error) { setError(error); }
            finally { setBusy(false); }
          };
          // Preserve native dock clearance (22px row + 4px dock padding + 4px root padding).
          return h('div', { 'data-composer-seat': '', style: { position: 'sticky', zIndex: 5, bottom: 0, padding: 'calc(var(--pa-notice-reserve, 44px) + 8px) 16px calc(30px + var(--dsh-content-font-delta-secondary, 0px))', flexShrink: 0 } },
            h('style', null, nativeControls.css),
            extensionsOpen && h(MenuSurface, { ref: extensions, className: 'pa-extension-panel', role: 'dialog', 'aria-label': '扩展' },
              h('span', { className: 'pa-extension-heading' }, '扩展'),
              h('div', { role: 'menu', 'aria-label': '扩展选项' },
                [['file', '文件', '选择文件或图片'], ['permission', '权限', '切换权限预设'], ['model', '模型', '选择对话模型']].map(([id, name, detail]) => h('button', {
                  key: id, type: 'button', role: 'menuitem', className: 'pa-extension-option', disabled: busy || disabled,
                  onClick: () => { setExtensionsOpen(false); if (text === '/') setText('');
                    if (id === 'file') input.current.click(); else if (id === 'permission') setPermissionOpen(value => value + 1); else setModelOpen(value => value + 1); },
                }, h('span', { className: 'pa-extension-caption' }, id === 'file' ? h(ReferenceIconRegular, { kind: 'file', size: 14 }) : id === 'permission' ? h(PermissionIconWorkspaceWriteRegular) : h(IconDataOutlineRegular), name, ' ', h('small', null, id)), h('small', null, detail))))),
            h('form', { onSubmit: submit, className: 'pa-native-card', 'data-composer-card': '' },
              h(ComposerQuotePreview, { quote, disabled: busy, onClear: () => setQuote?.(null) }),
              h(nativeControls.ComposerAttachments, { attachments: files, dropTarget, canAcceptDrop: !disabled && !busy,
                onAddFiles: addFiles, onRemoveAttachment: removeFile, onRetryFile: retryFile, readFileDrag: () => undefined,
                uploads: Object.fromEntries(files.map(file => [file.id, { status: file.status }])),
                uploadFailureText: () => '附件上传失败，请重试', dropLimits: { count: 8, size: '10MB' }, t: attachmentText }),
              h('textarea', { ref: editor, className: 'pa-native-input', value: text, disabled: disabled || paused || busy, placeholder: paused ? '已暂停，点击上方「启动」后继续对话' : '发送消息', 'aria-label': '发送消息', rows: 1,
                onPaste: handlePaste,
                onChange: event => { setText(event.target.value); setExtensionsOpen(event.target.value === '/'); },
                onKeyDown: event => { if (extensionsOpen && event.key === 'Enter') { event.preventDefault(); return; } if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void submit(); } } }),
              h('div', { className: 'pa-native-row' },
                h('input', { ref: input, type: 'file', multiple: true, hidden: true, disabled: busy || disabled, onChange: event => {
                  const incoming = Array.from(event.target.files ?? []); event.target.value = ''; if (incoming.length) void addFiles(incoming);
                } }),
                h('button', { type: 'button', className: 'pa-native-add', disabled: busy || disabled, 'aria-label': '扩展', 'aria-expanded': extensionsOpen, 'aria-haspopup': 'dialog', onClick: () => setExtensionsOpen(value => !value) }, h(IconPlusOutlineMedium, { size: 14 })),
                h(PermissionControl, { locked: busy || disabled, setError, openSignal: permissionOpen }),
                h('div', { className: 'pa-native-model' }, h(ModelControl, { locked: busy || disabled, openSignal: modelOpen })),
                h('button', { type: 'submit', className: 'pa-native-primary', 'aria-label': '发送', disabled: busy || disabled || (!text.trim() && !files.length) || files.some(file => file.status !== 'ready') }, h('svg', { viewBox: '0 0 16 16', width: 16, height: 16, 'aria-hidden': true }, h('path', { d: 'M8.3125 0.980183C8.66767 1.0531 8.97902 1.20418 9.2627 1.43233C9.48724 1.61297 9.73029 1.85793 9.97949 2.10714L14.707 6.83468L13.293 8.24874L9 3.95577V15.0417H7V3.95577L2.70703 8.24874L1.29297 6.83468L6.02051 2.10714C6.26971 1.85793 6.51277 1.61297 6.7373 1.43233C6.97662 1.23986 7.28445 1.04402 7.6875 0.980183C7.8973 0.947006 8.1031 0.95516 8.3125 0.980183Z', fill: 'currentColor' }))))));
        }
        function Composer({ renderFactorySlot, renderSlot, sessionId, loadState = {}, onReload, chatUI = {} }) {
          const [error, setError] = useState(null);
          const [quote, setQuote] = useState(null);
          const [navigation, setNavigation] = useState({ visible: false, unread: false });
          const [localReceipts, setLocalReceipts] = useState({});
          const [memoryNotice, setMemoryNotice] = useState(null);
          const [memoryFading, setMemoryFading] = useState(false);
          const [memoryReverting, setMemoryReverting] = useState(false);
          const [botPaused, setBotPaused] = useState(false);
          const [resumingBot, setResumingBot] = useState(false);
          useEffect(() => {
            const onBus = event => {
              const detail = event?.detail;
              if (detail?.type === 'state' && typeof detail.state?.runtime?.paused === 'boolean') {
                setBotPaused(detail.state.runtime.paused);
              } else if (detail?.type === 'paused' && typeof detail.paused === 'boolean') {
                setBotPaused(detail.paused);
              }
            };
            window.addEventListener('pa-bot-state', onBus);
            return () => window.removeEventListener('pa-bot-state', onBus);
          }, []);
          const resumeBot = async () => {
            if (resumingBot) return;
            setResumingBot(true);
            try {
              const res = await api('/api/v1/bot/resume', {});
              setBotPaused(Boolean(res?.paused));
              window.dispatchEvent(new CustomEvent('pa-bot-state', { detail: { type: 'paused', paused: false } }));
              window.dispatchEvent(new CustomEvent('pa-bot-state', { detail: { type: 'connected' } }));
            } catch (err) { setError(err); }
            finally { setResumingBot(false); }
          };
          const setReceipt = (id, state) => setLocalReceipts(prev => ({ ...prev, [id]: state }));
          const mergedChatUI = { ...chatUI, receipts: { ...localReceipts, ...chatUI.receipts } };
          const root = useRef(null);
          useEffect(() => {
            if (!memoryNotice?.change_id) { setMemoryFading(false); return; }
            setMemoryFading(false);
            const fadeTimer = setTimeout(() => setMemoryFading(true), 9_200);
            const clearTimer = setTimeout(() => setMemoryNotice(current => (current?.change_id === memoryNotice.change_id ? null : current)), 10_000);
            return () => { clearTimeout(fadeTimer); clearTimeout(clearTimer); };
          }, [memoryNotice?.change_id]);
          const revertMemory = async () => {
            if (!memoryNotice?.change_id || memoryReverting) return;
            const targetId = memoryNotice.change_id;
            setMemoryReverting(true);
            try {
              await api('/api/v1/memory/revert', { change_id: targetId });
              setMemoryNotice(current => (current?.change_id === targetId ? null : current));
            } catch (err) { setError(err); }
            finally { setMemoryReverting(false); }
          };
          useEffect(() => {
            // Match native ConversationWidthControls: publish the column size and
            // shared user preference; native main-body CSS owns the width formula.
            const shell = root.current;
            if (!shell) return;
            const publish = () => {
              const column = shell.offsetWidth;
              shell.style.setProperty('--dsh-conversation-column-width', `${column}px`);
              const preference = Number(localStorage.getItem('dsh.conversation.contentWidth'));
              if (Number.isFinite(preference) && preference > 0)
                shell.style.setProperty('--dsh-chat-user-width', `${Math.min(Math.max(preference, 640), Math.max(640, column - 176))}px`);
              else shell.style.removeProperty('--dsh-chat-user-width');
            };
            const observer = new ResizeObserver(publish);
            observer.observe(shell); publish();
            return () => observer.disconnect();
          }, []);
          useEffect(() => {
            const seat = root.current?.querySelector('[data-composer-seat]');
            if (!seat) return;
            const observer = new ResizeObserver(() => root.current?.style.setProperty('--pa-composer-height', `${seat.offsetHeight}px`));
            observer.observe(seat);
            return () => observer.disconnect();
          }, [sessionId]);
          const failure = loadState.error ?? error;
          useEffect(() => {
            const shell = root.current;
            const notices = shell?.querySelector('.pa-notice-position');
            if (!shell) return;
            if (!notices) { shell.style.removeProperty('--pa-notice-height'); return; }
            const measure = () => shell.style.setProperty('--pa-notice-height', `${notices.offsetHeight}px`);
            const observer = new ResizeObserver(measure);
            observer.observe(notices); measure();
            return () => observer.disconnect();
          }, [Boolean(failure), Boolean(memoryNotice)]);
          const reload = () => {
            setError(null);
            if (!sessionId) onReload?.();
            else window.dispatchEvent(new Event('pa-message'));
          };
          return h(LoadContext.Provider, { value: { setError, error, quote, setQuote, setReceipt, setNavigation, setMemoryNotice, dropTarget: root, chatUI: mergedChatUI } },
            h('div', { ref: root, className: 'pa-conversation-shell', 'aria-busy': !sessionId && !failure,
              style: { position: 'relative', display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 } },
              !sessionId && !failure && h('div', { className: 'pa-loading-transcript' }, h(ConversationSkeleton)),
              h('div', { inert: !sessionId ? '' : undefined, style: { display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 } },
                h('div', { 'data-conversation-content': '', 'data-content-phase': 'active', style: { overflowY: 'auto', display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 } }, sessionId && h(PublicViews, { sessionId }), h(InputComposer, { disabled: !sessionId, paused: botPaused, setError }))),
              sessionId && navigation.visible && h('button', {
                type: 'button', className: 'pa-scroll-to-bottom-pill',
                'aria-label': navigation.unread ? '有新消息，跳转最新对话' : '跳转最新对话',
                title: navigation.unread ? '有新消息，跳转最新对话' : '跳转最新对话', onClick: navigation.jump,
              }, h('svg', { viewBox: '0 0 256 256', fill: 'currentColor', 'aria-hidden': true },
                h('path', { d: 'M213.66,101.66l-80,80a8,8,0,0,1-11.32,0l-80-80A8,8,0,0,1,53.66,90.34L128,164.69l74.34-74.35a8,8,0,0,1,11.32,11.32Z' })),
                navigation.unread && h('i', { className: 'pa-scroll-to-bottom-dot', 'aria-hidden': true })),
              (failure || memoryNotice || botPaused) && h('div', { className: 'pa-notice-position' },
                botPaused && h('div', { className: 'pa-load-notice', role: 'status' },
                  h('span', null, '⏸️ 已暂停 · 自动提醒与新对话已停止'),
                  h('button', { type: 'button', className: 'pa-notice-action', disabled: resumingBot, onClick: resumeBot }, resumingBot ? '启动中…' : '启动')),
                memoryNotice && h(MemoryNotice, { notice: memoryNotice, botName, fading: memoryFading, reverting: memoryReverting, onRevert: revertMemory }),
                failure && renderSlot('personalAgent.error', { error: failure, onReload: reload }))));
        }
        function Skeleton({ width, height, circle = false }) {
          return h('div', { className: 'dot-skeleton', 'aria-hidden': true,
            style: { width, height, borderRadius: circle ? '50%' : 'var(--dsw-radius-sm)', flexShrink: 0 } });
        }
        function ConversationSkeleton() {
          return h('div', { className: 'pa-conversation-skeleton', role: 'status', 'aria-label': errorText('loading') },
            [false, true, false, true].map((user, index) => h('div', { key: index,
              style: { display: 'flex', justifyContent: user ? 'flex-end' : 'flex-start', margin: '20px 0' } },
              h('div', { style: { width: user ? '36%' : '62%', maxWidth: user ? 300 : 520, display: 'grid', gap: 10,
                padding: '16px 18px', borderRadius: 20, background: 'color-mix(in srgb, var(--dsw-alias-label-secondary) 4%, transparent)' } },
                h(Skeleton, { width: '86%', height: 12 }), h(Skeleton, { width: user ? '55%' : '98%', height: 12 }),
                !user && h(Skeleton, { width: '64%', height: 12 })))));
        }
        function Avatar({ url, size }) {
          const imgRef = useRef(null);
          const [loadedUrl, setLoadedUrl] = useState(() => (typeof url === 'string' && url.startsWith('data:image/') ? url : ''));
          const [failedUrl, setFailedUrl] = useState('');
          useEffect(() => {
            if (!url) return;
            const el = imgRef.current;
            if (el && el.complete && el.naturalWidth > 0) setLoadedUrl(url);
          }, [url]);
          const loaded = Boolean(url) && (loadedUrl === url || url.startsWith('data:image/'));
          const failed = Boolean(url) && failedUrl === url;
          return h('div', { style: { position: 'relative', width: size, height: size, borderRadius: '50%', cornerShape: 'round', clipPath: 'circle(50%)', overflow: 'hidden' } },
            url && !failed && h('img', { ref: imgRef, src: url, alt: '', width: size, height: size,
              onLoad: () => { setFailedUrl(''); setLoadedUrl(url); },
              onError: () => setFailedUrl(url),
              style: { objectFit: 'cover', display: 'block', opacity: loaded ? 1 : 0, transition: 'opacity 220ms cubic-bezier(0.22, 1, 0.36, 1)' } }),
            url && !loaded && !failed && h('div', { style: { position: 'absolute', inset: 0 } },
              h(Skeleton, { width: size, height: size, circle: true })));
        }
        function ProfileSkeleton({ size = 80 }) {
          return h('div', { 'aria-busy': true, style: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: size === 56 ? 4 : 12 } },
            h(Skeleton, { width: size, height: size, circle: true }),
            h(Skeleton, { width: 96, height: size === 56 ? 24 : 28 }));
        }
        const PA_ACCENTS = [
          { id: 'blue', label: '蓝色', light: '#3765F2', dark: '#4773F5' },
          { id: 'cyan', label: '青蓝', light: '#00B1FF', dark: '#0AA7ED' },
          { id: 'green', label: '青绿', light: '#03BB9D', dark: '#0CAF94' },
          { id: 'lime', label: '黄绿', light: '#B9D712', dark: '#ADC919' },
          { id: 'yellow', label: '黄色', light: '#FECD3C', dark: '#EDBF35' },
          { id: 'orange', label: '橙色', light: '#FD8164', dark: '#ED795F' },
          { id: 'pink', label: '粉色', light: '#FA70A7', dark: '#ED6B9F' },
          { id: 'magenta', label: '品红', light: '#DB6BDC', dark: '#CD62CF' },
          { id: 'purple', label: '紫色', light: '#A459FF', dark: '#9A53EF' },
          { id: 'black', label: '黑色', light: '#000000', dark: '#FFFFFF' },
        ];
        function hexToRgb(hex) {
          const clean = String(hex).replace(/^#/, '');
          return [
            parseInt(clean.slice(0, 2), 16),
            parseInt(clean.slice(2, 4), 16),
            parseInt(clean.slice(4, 6), 16),
          ];
        }
        function rgbToOklab(r8, g8, b8) {
          const lin = c => {
            const s = c / 255;
            return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
          };
          const r = lin(r8), g = lin(g8), b = lin(b8);
          const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
          const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
          const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
          return {
            L: 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
            a: 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
            b: 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
          };
        }
        const PA_CHROMATIC_OKLAB = PA_ACCENTS.filter(a => a.id !== 'black').map(a => {
          const [r, g, b] = hexToRgb(a.light);
          return { id: a.id, lab: rgbToOklab(r, g, b) };
        });
        function matchAccentFromPixels(data, width, height) {
          if (!data || !width || !height) return 'black';
          const bins = Array.from({ length: 12 }, () => ({ weight: 0, L: 0, a: 0, b: 0 }));
          let opaqueWeight = 0;
          let chromaticWeight = 0;
          for (let y = 0; y < height; y++) {
            const dy = ((y + 0.5) / height - 0.5) * 2;
            for (let x = 0; x < width; x++) {
              const dx = ((x + 0.5) / width - 0.5) * 2;
              const dist = Math.hypot(dx, dy);
              if (dist > 1.05) continue;
              const idx = (y * width + x) * 4;
              const alpha = data[idx + 3];
              if (alpha < 128) continue;
              const centerW = dist <= 0.7 ? 1 : Math.max(0.25, 1 - (dist - 0.7) * 2);
              opaqueWeight += centerW;
              const lab = rgbToOklab(data[idx], data[idx + 1], data[idx + 2]);
              const chroma = Math.hypot(lab.a, lab.b);
              if (chroma < 0.045 || lab.L < 0.14 || lab.L > 0.96) continue;
              const w = centerW * (chroma * chroma + 0.02);
              chromaticWeight += centerW;
              let angle = Math.atan2(lab.b, lab.a);
              if (angle < 0) angle += Math.PI * 2;
              const binIdx = Math.min(11, Math.floor((angle / (Math.PI * 2)) * 12));
              const bin = bins[binIdx];
              bin.weight += w;
              bin.L += lab.L * w;
              bin.a += lab.a * w;
              bin.b += lab.b * w;
            }
          }
          if (!opaqueWeight || chromaticWeight / opaqueWeight < 0.08) return 'black';
          let bestBin = 0;
          for (let i = 1; i < bins.length; i++) {
            if (bins[i].weight > bins[bestBin].weight) bestBin = i;
          }
          if (bins[bestBin].weight <= 0) return 'black';
          const prevBin = (bestBin + 11) % 12;
          const nextBin = (bestBin + 1) % 12;
          let totalW = bins[bestBin].weight;
          let sumL = bins[bestBin].L;
          let sumA = bins[bestBin].a;
          let sumB = bins[bestBin].b;
          for (const neighbor of [prevBin, nextBin]) {
            if (bins[neighbor].weight >= bins[bestBin].weight * 0.35) {
              totalW += bins[neighbor].weight;
              sumL += bins[neighbor].L;
              sumA += bins[neighbor].a;
              sumB += bins[neighbor].b;
            }
          }
          const avgL = sumL / totalW;
          const avgA = sumA / totalW;
          const avgB = sumB / totalW;
          let closest = 'black';
          let minDist = Infinity;
          for (const cand of PA_CHROMATIC_OKLAB) {
            const dL = avgL - cand.lab.L;
            const da = avgA - cand.lab.a;
            const db = avgB - cand.lab.b;
            const d = da * da + db * db + 0.25 * dL * dL;
            if (d < minDist) {
              minDist = d;
              closest = cand.id;
            }
          }
          return closest;
        }
        async function extractAccentFromImageUrl(url) {
          if (!url || typeof document === 'undefined' || typeof Image === 'undefined') return 'black';
          try {
            const image = new Image();
            if (/^https?:\/\//.test(url)) image.crossOrigin = 'anonymous';
            image.src = url;
            await image.decode();
            const size = 48;
            const canvas = document.createElement('canvas');
            canvas.width = size;
            canvas.height = size;
            const ctx2d = canvas.getContext?.('2d', { willReadFrequently: true });
            if (!ctx2d) return 'black';
            const side = Math.min(image.naturalWidth || size, image.naturalHeight || size);
            const sx = Math.floor(((image.naturalWidth || size) - side) / 2);
            const sy = Math.floor(((image.naturalHeight || size) - side) / 2);
            ctx2d.drawImage(image, sx, sy, side, side, 0, 0, size, size);
            const imgData = ctx2d.getImageData(0, 0, size, size);
            return matchAccentFromPixels(imgData.data, size, size);
          } catch {
            return 'black';
          }
        }
        function resolveAccentStyle(accentId) {
          const accent = PA_ACCENTS.find(a => a.id === accentId);
          if (!accent) return {};
          const isNeutral = accent.id === 'black';
          const fill = `light-dark(${accent.light}, ${accent.dark})`;
          const hover = isNeutral
            ? 'light-dark(#262626, #e5e7eb)'
            : `light-dark(color-mix(in srgb, ${accent.light} 88%, #000000), color-mix(in srgb, ${accent.dark} 88%, #ffffff))`;
          const ink = isNeutral
            ? 'light-dark(#171717, #ffffff)'
            : `light-dark(color-mix(in srgb, ${accent.light} 72%, #000000), ${accent.dark})`;
          const onFill = isNeutral ? 'light-dark(#ffffff, #101216)' : '#ffffff';
          return {
            '--pa-accent': fill,
            '--pa-accent-hover': hover,
            '--pa-accent-ink': ink,
            '--pa-user-bubble-bg': fill,
            '--pa-user-bubble-fg': onFill,
            '--dsw-alias-state-business-primary': ink,
            '--dsw-alias-button-info-fill': fill,
            '--dsw-alias-button-info-hover': hover,
            '--dsw-alias-label-on-color': onFill,
          };
        }
        function ProfileTextPage({ title, field, value, onBack, onSave, saving, error, editing, setEditing }) {
          const [draft, setDraft] = useState(value);
          const input = useRef(null);
          useEffect(() => { if (editing) input.current?.focus(); }, [editing]);
          return h('section', { className: 'dot-description-page' },
            h('header', { className: 'dot-description-header' },
              h('button', { type: 'button', className: 'dot-description-back', 'aria-label': '返回', disabled: saving, onClick: onBack }, h(IconChevronLeftOutlineRegular, { size: 20 })),
              h('h2', { id: 'personal-agent-text-title' }, title)),
            h('div', { className: 'dot-description-body' },
              editing ? h('div', { className: 'dot-description-edit-area' },
                h('textarea', { ref: input, className: 'dot-description-editor', value: draft, 'aria-label': title, 'aria-invalid': !!error, disabled: saving,
                  onChange: event => setDraft(event.target.value) }),
                h('button', { type: 'button', className: 'dot-description-save', 'aria-label': `保存${title}`, disabled: saving,
                  onClick: async () => { if (await onSave({ [field]: draft })) setEditing(false); } }, h(IconCheckOutlineRegular, { size: 18 })))
                : h('button', { type: 'button', className: 'dot-description-text', 'data-empty': !value.trim() || undefined, onClick: () => { setDraft(value); setEditing(true); } }, value.trim() ? value : `添加${title}`),
              h('div', { role: error ? 'alert' : undefined, className: 'dot-description-error' }, error)));
        }

        function formatActivityDayGroup(iso, now = new Date()) {
          const ms = Date.parse(iso ?? '');
          if (!Number.isFinite(ms)) return '更早';
          const d = new Date(ms);
          const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
          const startOfItem = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
          const diffDays = Math.round((startOfToday - startOfItem) / 86400000);
          if (diffDays === 0) return '今天';
          if (diffDays === 1) return '昨天';
          if (d.getFullYear() === now.getFullYear()) return `${d.getMonth() + 1}月${d.getDate()}日`;
          return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
        }
        function formatActivityNextRun(iso, now = new Date()) {
          const ms = Date.parse(iso ?? '');
          if (!Number.isFinite(ms)) return '';
          const diffMs = ms - now.getTime();
          if (diffMs <= 60_000) return '即将触发';
          if (diffMs < 3600_000) return `${Math.ceil(diffMs / 60_000)} 分钟后`;
          const d = new Date(ms);
          const hhmm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
          const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
          const startOfItem = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
          const diffDays = Math.round((startOfItem - startOfToday) / 86400000);
          if (diffDays === 0) return `今天 ${hhmm}`;
          if (diffDays === 1) return `明天 ${hhmm}`;
          return `${d.getMonth() + 1}月${d.getDate()}日 ${hhmm}`;
        }
        function formatActivityShortTime(iso, now = new Date()) {
          const ms = Date.parse(iso ?? '');
          if (!Number.isFinite(ms)) return '';
          const diffMs = now.getTime() - ms;
          if (diffMs >= 0 && diffMs < 60_000) return '刚刚';
          if (diffMs >= 0 && diffMs < 3600_000) return `${Math.floor(diffMs / 60_000)} 分钟前`;
          const d = new Date(ms);
          return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
        }
        function activityStatusPrefix(item) {
          if (item.category === 'proactive' && item.bucket === 'scheduled') {
            return item.status === 'paused' ? '已暂停跟踪' : '正在跟踪';
          }
          const map = {
            pending_user: '待确认',
            running: '进行中',
            queued: '排队中',
            scheduled: '计划中',
            paused: '已暂停',
            completed: '已完成',
            failed: '执行失败',
            cancelled: '已取消',
            skipped: '已跳过',
            info: '动态',
          };
          return map[item.status] ?? '动态';
        }
        // Phosphor regular SVG paths sourced from develop/libray/phosphor/regular (MIT).
        const ACTIVITY_ICON_PATHS = {
          alarm: 'M128,40a96,96,0,1,0,96,96A96.11,96.11,0,0,0,128,40Zm0,176a80,80,0,1,1,80-80A80.09,80.09,0,0,1,128,216ZM61.66,37.66l-32,32A8,8,0,0,1,18.34,58.34l32-32A8,8,0,0,1,61.66,37.66Zm176,32a8,8,0,0,1-11.32,0l-32-32a8,8,0,0,1,11.32-11.32l32,32A8,8,0,0,1,237.66,69.66ZM184,128a8,8,0,0,1,0,16H128a8,8,0,0,1-8-8V80a8,8,0,0,1,16,0v48Z',
          'magnifying-glass': 'M229.66,218.34l-50.07-50.06a88.11,88.11,0,1,0-11.31,11.31l50.06,50.07a8,8,0,0,0,11.32-11.32ZM40,112a72,72,0,1,1,72,72A72.08,72.08,0,0,1,40,112Z',
          gear: 'M128,80a48,48,0,1,0,48,48A48.05,48.05,0,0,0,128,80Zm0,80a32,32,0,1,1,32-32A32,32,0,0,1,128,160Zm88-29.84q.06-2.16,0-4.32l14.92-18.64a8,8,0,0,0,1.48-7.06,107.21,107.21,0,0,0-10.88-26.25,8,8,0,0,0-6-3.93l-23.72-2.64q-1.48-1.56-3-3L186,40.54a8,8,0,0,0-3.94-6,107.71,107.71,0,0,0-26.25-10.87,8,8,0,0,0-7.06,1.49L130.16,40Q128,40,125.84,40L107.2,25.11a8,8,0,0,0-7.06-1.48A107.6,107.6,0,0,0,73.89,34.51a8,8,0,0,0-3.93,6L67.32,64.27q-1.56,1.49-3,3L40.54,70a8,8,0,0,0-6,3.94,107.71,107.71,0,0,0-10.87,26.25,8,8,0,0,0,1.49,7.06L40,125.84Q40,128,40,130.16L25.11,148.8a8,8,0,0,0-1.48,7.06,107.21,107.21,0,0,0,10.88,26.25,8,8,0,0,0,6,3.93l23.72,2.64q1.49,1.56,3,3L70,215.46a8,8,0,0,0,3.94,6,107.71,107.71,0,0,0,26.25,10.87,8,8,0,0,0,7.06-1.49L125.84,216q2.16.06,4.32,0l18.64,14.92a8,8,0,0,0,7.06,1.48,107.21,107.21,0,0,0,26.25-10.88,8,8,0,0,0,3.93-6l2.64-23.72q1.56-1.48,3-3L215.46,186a8,8,0,0,0,6-3.94,107.71,107.71,0,0,0,10.87-26.25,8,8,0,0,0-1.49-7.06Zm-16.1-6.5a73.93,73.93,0,0,1,0,8.68,8,8,0,0,0,1.74,5.48l14.19,17.73a91.57,91.57,0,0,1-6.23,15L187,173.11a8,8,0,0,0-5.1,2.64,74.11,74.11,0,0,1-6.14,6.14,8,8,0,0,0-2.64,5.1l-2.51,22.58a91.32,91.32,0,0,1-15,6.23l-17.74-14.19a8,8,0,0,0-5-1.75h-.48a73.93,73.93,0,0,1-8.68,0,8,8,0,0,0-5.48,1.74L100.45,215.8a91.57,91.57,0,0,1-15-6.23L82.89,187a8,8,0,0,0-2.64-5.1,74.11,74.11,0,0,1-6.14-6.14,8,8,0,0,0-5.1-2.64L46.43,170.6a91.32,91.32,0,0,1-6.23-15l14.19-17.74a8,8,0,0,0,1.74-5.48,73.93,73.93,0,0,1,0-8.68,8,8,0,0,0-1.74-5.48L40.2,100.45a91.57,91.57,0,0,1,6.23-15L69,82.89a8,8,0,0,0,5.1-2.64,74.11,74.11,0,0,1,6.14-6.14A8,8,0,0,0,82.89,69L85.4,46.43a91.32,91.32,0,0,1,15-6.23l17.74,14.19a8,8,0,0,0,5.48,1.74,73.93,73.93,0,0,1,8.68,0,8,8,0,0,0,5.48-1.74L155.55,40.2a91.57,91.57,0,0,1,15,6.23L173.11,69a8,8,0,0,0,2.64,5.1,74.11,74.11,0,0,1,6.14,6.14,8,8,0,0,0,5.1,2.64l22.58,2.51a91.32,91.32,0,0,1,6.23,15l-14.19,17.74A8,8,0,0,0,199.87,123.66Z',
          wrench: 'M226.76,69a8,8,0,0,0-12.84-2.88l-40.3,37.19-17.23-3.7-3.7-17.23,37.19-40.3A8,8,0,0,0,187,29.24,72,72,0,0,0,88,96,72.34,72.34,0,0,0,94,124.94L33.79,177c-.15.12-.29.26-.43.39a32,32,0,0,0,45.26,45.26c.13-.13.27-.28.39-.42L131.06,162A72,72,0,0,0,232,96,71.56,71.56,0,0,0,226.76,69ZM160,152a56.14,56.14,0,0,1-27.07-7,8,8,0,0,0-9.92,1.77L67.11,211.51a16,16,0,0,1-22.62-22.62L109.18,133a8,8,0,0,0,1.77-9.93,56,56,0,0,1,58.36-82.31l-31.2,33.81a8,8,0,0,0-1.94,7.1L141.83,108a8,8,0,0,0,6.14,6.14l26.35,5.66a8,8,0,0,0,7.1-1.94l33.81-31.2A56.06,56.06,0,0,1,160,152Z',
          'bell-ringing': 'M224,71.1a8,8,0,0,1-10.78-3.42,94.13,94.13,0,0,0-33.46-36.91,8,8,0,1,1,8.54-13.54,111.46,111.46,0,0,1,39.12,43.09A8,8,0,0,1,224,71.1ZM35.71,72a8,8,0,0,0,7.1-4.32A94.13,94.13,0,0,1,76.27,30.77a8,8,0,1,0-8.54-13.54A111.46,111.46,0,0,0,28.61,60.32,8,8,0,0,0,35.71,72Zm186.1,103.94A16,16,0,0,1,208,200H167.2a40,40,0,0,1-78.4,0H48a16,16,0,0,1-13.79-24.06C43.22,160.39,48,138.28,48,112a80,80,0,0,1,160,0C208,138.27,212.78,160.38,221.81,175.94ZM150.62,200H105.38a24,24,0,0,0,45.24,0ZM208,184c-10.64-18.27-16-42.49-16-72a64,64,0,0,0-128,0c0,29.52-5.38,53.74-16,72Z',
          'pause-circle': 'M128,24A104,104,0,1,0,232,128,104.11,104.11,0,0,0,128,24Zm0,192a88,88,0,1,1,88-88A88.1,88.1,0,0,1,128,216ZM112,96v64a8,8,0,0,1-16,0V96a8,8,0,0,1,16,0Zm48,0v64a8,8,0,0,1-16,0V96a8,8,0,0,1,16,0Z',
          'warning-circle': 'M128,24A104,104,0,1,0,232,128,104.11,104.11,0,0,0,128,24Zm0,192a88,88,0,1,1,88-88A88.1,88.1,0,0,1,128,216Zm-8-80V80a8,8,0,0,1,16,0v56a8,8,0,0,1-16,0Zm20,36a12,12,0,1,1-12-12A12,12,0,0,1,140,172Z',
          bell: 'M221.8,175.94C216.25,166.38,208,139.33,208,104a80,80,0,1,0-160,0c0,35.34-8.26,62.38-13.81,71.94A16,16,0,0,0,48,200H88.81a40,40,0,0,0,78.38,0H208a16,16,0,0,0,13.8-24.06ZM128,216a24,24,0,0,1-22.62-16h45.24A24,24,0,0,1,128,216ZM48,184c7.7-13.24,16-43.92,16-80a64,64,0,1,1,128,0c0,36.05,8.28,66.73,16,80Z',
          'dots-three': 'M140,128a12,12,0,1,1-12-12A12,12,0,0,1,140,128Zm56-12a12,12,0,1,0,12,12A12,12,0,0,0,196,116ZM60,116a12,12,0,1,0,12,12A12,12,0,0,0,60,116Z',
          pause: 'M200,32H160a16,16,0,0,0-16,16V208a16,16,0,0,0,16,16h40a16,16,0,0,0,16-16V48A16,16,0,0,0,200,32Zm0,176H160V48h40ZM96,32H56A16,16,0,0,0,40,48V208a16,16,0,0,0,16,16H96a16,16,0,0,0,16-16V48A16,16,0,0,0,96,32Zm0,176H56V48H96Z',
          play: 'M232.4,114.49,88.32,26.35a16,16,0,0,0-16.2-.3A15.86,15.86,0,0,0,64,39.87V216.13A15.94,15.94,0,0,0,80,232a16.07,16.07,0,0,0,8.36-2.35L232.4,141.51a15.81,15.81,0,0,0,0-27ZM80,215.94V40l143.83,88Z',
          trash: 'M216,48H176V40a24,24,0,0,0-24-24H104A24,24,0,0,0,80,40v8H40a8,8,0,0,0,0,16h8V208a16,16,0,0,0,16,16H192a16,16,0,0,0,16-16V64h8a8,8,0,0,0,0-16ZM96,40a8,8,0,0,1,8-8h48a8,8,0,0,1,8,8v8H96Zm96,168H64V64H192ZM112,104v64a8,8,0,0,1-16,0V104a8,8,0,0,1,16,0Zm48,0v64a8,8,0,0,1-16,0V104a8,8,0,0,1,16,0Z',
          'x-circle': 'M165.66,101.66,139.31,128l26.35,26.34a8,8,0,0,1-11.32,11.32L128,139.31l-26.34,26.35a8,8,0,0,1-11.32-11.32L116.69,128,90.34,101.66a8,8,0,0,1,11.32-11.32L128,116.69l26.34-26.35a8,8,0,0,1,11.32,11.32ZM232,128A104,104,0,1,1,128,24,104.11,104.11,0,0,1,232,128Zm-16,0a88,88,0,1,0-88,88A88.1,88.1,0,0,0,216,128Z',
          check: 'M229.66,77.66l-128,128a8,8,0,0,1-11.32,0l-56-56a8,8,0,0,1,11.32-11.32L96,188.69,218.34,66.34a8,8,0,0,1,11.32,11.32Z',
          x: 'M205.66,194.34a8,8,0,0,1-11.32,11.32L128,139.31,61.66,205.66a8,8,0,0,1-11.32-11.32L116.69,128,50.34,61.66A8,8,0,0,1,61.66,50.34L128,116.69l66.34-66.35a8,8,0,0,1,11.32,11.32L139.31,128Z',
          'arrows-clockwise': 'M224,48V96a8,8,0,0,1-8,8H168a8,8,0,0,1,0-16h28.69L182.06,73.37a79.56,79.56,0,0,0-56.13-23.43h-.45A79.52,79.52,0,0,0,69.59,72.71,8,8,0,0,1,58.41,61.27a96,96,0,0,1,135,.79L208,76.69V48a8,8,0,0,1,16,0ZM186.41,183.29a80,80,0,0,1-112.47-.66L59.31,168H88a8,8,0,0,0,0-16H40a8,8,0,0,0-8,8v48a8,8,0,0,0,16,0V179.31l14.63,14.63A95.43,95.43,0,0,0,130,222.06h.53a95.36,95.36,0,0,0,67.07-27.33,8,8,0,0,0-11.18-11.44Z',
          'check-circle': 'M173.66,98.34a8,8,0,0,1,0,11.32l-56,56a8,8,0,0,1-11.32,0l-24-24a8,8,0,0,1,11.32-11.32L112,148.69l50.34-50.35A8,8,0,0,1,173.66,98.34ZM232,128A104,104,0,1,1,128,24,104.11,104.11,0,0,1,232,128Zm-16,0a88,88,0,1,0-88,88A88.1,88.1,0,0,0,216,128Z',
          prohibit: 'M128,24A104,104,0,1,0,232,128,104.11,104.11,0,0,0,128,24Zm88,104a87.56,87.56,0,0,1-20.41,56.28L71.72,60.4A88,88,0,0,1,216,128ZM40,128A87.56,87.56,0,0,1,60.41,71.72L184.28,195.6A88,88,0,0,1,40,128Z',
          'chat-circle': 'M128,24A104,104,0,0,0,36.18,176.88L24.83,210.93a16,16,0,0,0,20.24,20.24l34.05-11.35A104,104,0,1,0,128,24Zm0,192a87.87,87.87,0,0,1-44.06-11.81,8,8,0,0,0-6.54-.67L40,216,52.47,178.6a8,8,0,0,0-.66-6.54A88,88,0,1,1,128,216Z',
          'sliders-horizontal': 'M40,88H73a32,32,0,0,0,62,0h81a8,8,0,0,0,0-16H135a32,32,0,0,0-62,0H40a8,8,0,0,0,0,16Zm64-24A16,16,0,1,1,88,80,16,16,0,0,1,104,64ZM216,168H199a32,32,0,0,0-62,0H40a8,8,0,0,0,0,16h97a32,32,0,0,0,62,0h17a8,8,0,0,0,0-16Zm-48,24a16,16,0,1,1,16-16A16,16,0,0,1,168,192Z',
          brain: 'M248,124a56.11,56.11,0,0,0-32-50.61V72a48,48,0,0,0-88-26.49A48,48,0,0,0,40,72v1.39a56,56,0,0,0,0,101.2V176a48,48,0,0,0,88,26.49A48,48,0,0,0,216,176v-1.41A56.09,56.09,0,0,0,248,124ZM88,208a32,32,0,0,1-31.81-28.56A55.87,55.87,0,0,0,64,180h8a8,8,0,0,0,0-16H64A40,40,0,0,1,50.67,86.27,8,8,0,0,0,56,78.73V72a32,32,0,0,1,64,0v68.26A47.8,47.8,0,0,0,88,128a8,8,0,0,0,0,16,32,32,0,0,1,0,64Zm104-44h-8a8,8,0,0,0,0,16h8a55.87,55.87,0,0,0,7.81-.56A32,32,0,1,1,168,144a8,8,0,0,0,0-16,47.8,47.8,0,0,0-32,12.26V72a32,32,0,0,1,64,0v6.73a8,8,0,0,0,5.33,7.54A40,40,0,0,1,192,164Zm16-52a8,8,0,0,1-8,8h-4a36,36,0,0,1-36-36V80a8,8,0,0,1,16,0v4a20,20,0,0,0,20,20h4A8,8,0,0,1,208,112ZM60,120H56a8,8,0,0,1,0-16h4A20,20,0,0,0,80,84V80a8,8,0,0,1,16,0v4A36,36,0,0,1,60,120Z',
          cpu: 'M152,96H104a8,8,0,0,0-8,8v48a8,8,0,0,0,8,8h48a8,8,0,0,0,8-8V104A8,8,0,0,0,152,96Zm-8,48H112V112h32Zm88,0H216V112h16a8,8,0,0,0,0-16H216V56a16,16,0,0,0-16-16H160V24a8,8,0,0,0-16,0V40H112V24a8,8,0,0,0-16,0V40H56A16,16,0,0,0,40,56V96H24a8,8,0,0,0,0,16H40v32H24a8,8,0,0,0,0,16H40v40a16,16,0,0,0,16,16H96v16a8,8,0,0,0,16,0V216h32v16a8,8,0,0,0,16,0V216h40a16,16,0,0,0,16-16V160h16a8,8,0,0,0,0-16Zm-32,56H56V56H200v95.87s0,.09,0,.13,0,.09,0,.13V200Z',
          plus: 'M224,128a8,8,0,0,1-8,8H136v80a8,8,0,0,1-16,0V136H40a8,8,0,0,1,0-16h80V40a8,8,0,0,1,16,0v80h80A8,8,0,0,1,224,128Z',
          copy: 'M216,32H88a8,8,0,0,0-8,8V80H40a8,8,0,0,0-8,8V216a8,8,0,0,0,8,8H168a8,8,0,0,0,8-8V176h40a8,8,0,0,0,8-8V40A8,8,0,0,0,216,32ZM160,208H48V96H160Zm48-48H176V88a8,8,0,0,0-8-8H96V48H208Z',
          'qr-code': 'M104,40H56A16,16,0,0,0,40,56v48a16,16,0,0,0,16,16h48a16,16,0,0,0,16-16V56A16,16,0,0,0,104,40Zm0,64H56V56h48v48Zm0,32H56a16,16,0,0,0-16,16v48a16,16,0,0,0,16,16h48a16,16,0,0,0,16-16V152A16,16,0,0,0,104,136Zm0,64H56V152h48v48ZM200,40H152a16,16,0,0,0-16,16v48a16,16,0,0,0,16,16h48a16,16,0,0,0,16-16V56A16,16,0,0,0,200,40Zm0,64H152V56h48v48Zm-64,72V144a8,8,0,0,1,16,0v32a8,8,0,0,1-16,0Zm80-16a8,8,0,0,1-8,8H184v40a8,8,0,0,1-8,8H144a8,8,0,0,1,0-16h24V144a8,8,0,0,1,16,0v8h24A8,8,0,0,1,216,160Zm0,32v16a8,8,0,0,1-16,0V192a8,8,0,0,1,16,0Z',
          'link-break': 'M198.63,57.37a32,32,0,0,0-45.19-.06L141.79,69.52a8,8,0,0,1-11.58-11l11.72-12.29a1.59,1.59,0,0,1,.13-.13,48,48,0,0,1,67.88,67.88,1.59,1.59,0,0,1-.13.13l-12.29,11.72a8,8,0,0,1-11-11.58l12.21-11.65A32,32,0,0,0,198.63,57.37ZM114.21,186.48l-11.65,12.21a32,32,0,0,1-45.25-45.25l12.21-11.65a8,8,0,0,0-11-11.58L46.19,141.93a1.59,1.59,0,0,0-.13.13,48,48,0,0,0,67.88,67.88,1.59,1.59,0,0,0,.13-.13l11.72-12.29a8,8,0,1,0-11.58-11ZM216,152H192a8,8,0,0,0,0,16h24a8,8,0,0,0,0-16ZM40,104H64a8,8,0,0,0,0-16H40a8,8,0,0,0,0,16Zm120,80a8,8,0,0,0-8,8v24a8,8,0,0,0,16,0V192A8,8,0,0,0,160,184ZM96,72a8,8,0,0,0,8-8V40a8,8,0,0,0-16,0V64A8,8,0,0,0,96,72Z',
          'caret-down': 'M213.66,101.66l-80,80a8,8,0,0,1-11.32,0l-80-80A8,8,0,0,1,53.66,90.34L128,164.69l74.34-74.35a8,8,0,0,1,11.32,11.32Z',
        };
        function ActivitySvgIcon({ name, size = 18 }) {
          const d = ACTIVITY_ICON_PATHS[name] ?? ACTIVITY_ICON_PATHS.bell;
          return h('svg', { viewBox: '0 0 256 256', width: size, height: size, fill: 'currentColor', 'aria-hidden': true },
            h('path', { d }));
        }
        function activityCardVisual(item) {
          if (item.status === 'failed') return { icon: 'warning-circle', tone: 'error' };
          if (item.status === 'pending_user' || item.bucket === 'attention') return { icon: 'bell-ringing', tone: 'attention' };
          if (item.status === 'paused') return { icon: 'pause-circle', tone: 'muted' };
          if (item.status === 'cancelled' || item.status === 'skipped') return { icon: 'prohibit', tone: 'muted' };
          if (item.category === 'proactive') return { icon: 'magnifying-glass', tone: 'proactive' };
          if (item.category === 'schedule') return { icon: 'alarm', tone: 'schedule' };
          if (item.category === 'task') return { icon: item.status === 'running' || item.status === 'queued' ? 'gear' : 'wrench', tone: 'task' };
          return { icon: 'bell', tone: 'system' };
        }
        function activityActionIcon(actionId) {
          const map = {
            pause: 'pause',
            resume: 'play',
            delete: 'trash',
            cancel: 'x-circle',
            approve: 'check',
            deny: 'x',
            scan_now: 'arrows-clockwise',
            resolve: 'check-circle',
          };
          return map[actionId] ?? 'gear';
        }
        function groupHistoryByDate(items, now = new Date()) {
          const groups = [];
          const byLabel = new Map();
          for (const item of items) {
            const label = formatActivityDayGroup(item.occurred_at || item.created_at, now);
            let group = byLabel.get(label);
            if (!group) {
              group = { label, items: [] };
              byLabel.set(label, group);
              groups.push(group);
            }
            group.items.push(item);
          }
          return groups;
        }
        function ActivityCard({ item, menuOpen = false, onToggleMenu, busyAction, confirmKey, onAction }) {
          const visual = activityCardVisual(item);
          const prefix = activityStatusPrefix(item);
          const parts = [prefix];
          if (item.bucket === 'scheduled' && item.status !== 'paused' && item.next_run_at) {
            const nextText = formatActivityNextRun(item.next_run_at);
            if (nextText) parts.push(`下次 ${nextText}`);
          } else if (item.bucket === 'history') {
            const shortTime = formatActivityShortTime(item.occurred_at || item.created_at);
            if (shortTime) parts.push(shortTime);
          }
          if (item.summary) parts.push(item.summary);
          const descText = parts.join(' · ');
          const hasLiveDot = item.status === 'running' || item.status === 'pending_user';
          const actions = Array.isArray(item.actions) ? item.actions : [];
          return h('div', { className: `dot-activity-card${menuOpen ? ' is-menu-open' : ''}`, 'data-activity-id': item.id, 'data-status': item.status },
            h('div', { className: `dot-activity-card-icon is-${visual.tone}`, 'aria-hidden': true },
              h(ActivitySvgIcon, { name: visual.icon, size: 19 })),
            h('div', { className: 'dot-activity-card-main' },
              h('div', { className: 'dot-activity-card-title-row' },
                h('span', { className: 'dot-activity-card-title', title: item.title }, item.title),
                hasLiveDot && h('span', {
                  className: `dot-activity-status-dot${item.status === 'pending_user' ? ' is-attention' : ' is-running'}`,
                  'aria-hidden': true,
                })),
              h('div', { className: 'dot-activity-card-desc' }, descText)),
            actions.length > 0 && h('div', { className: 'dot-activity-more-wrap' },
              h('button', {
                type: 'button',
                className: `dot-activity-more-btn${menuOpen ? ' is-open' : ''}`,
                'aria-label': `更多操作：${item.title}`,
                'aria-haspopup': 'menu',
                'aria-expanded': menuOpen,
                onClick: event => { event.stopPropagation(); onToggleMenu?.(item.id); },
              }, h(ActivitySvgIcon, { name: 'dots-three', size: 18 })),
              menuOpen && h('div', { className: 'dot-activity-menu', role: 'menu', 'aria-label': `${item.title} 操作菜单`, onClick: event => event.stopPropagation() },
                actions.map(act => {
                  const key = `${item.id}:${act.id}`;
                  const isBusy = busyAction === key;
                  const isConfirming = Boolean(act.danger && confirmKey === key);
                  return h('button', {
                    key: act.id,
                    type: 'button',
                    role: 'menuitem',
                    className: `dot-activity-menu-item${act.danger ? ' is-danger' : ''}${isConfirming ? ' is-confirming' : ''}`,
                    disabled: Boolean(busyAction),
                    onClick: () => onAction(item, act),
                  },
                    h('span', { className: 'dot-activity-menu-icon', 'aria-hidden': true },
                      h(ActivitySvgIcon, { name: activityActionIcon(act.id), size: 15 })),
                    h('span', { className: 'dot-activity-menu-label' }, isBusy ? '处理中…' : isConfirming ? `确认${act.label}？` : act.label));
                }))));
        }
        const ACTIVITY_FILTERS = [
          ['', '全部'],
          ['task', '任务'],
          ['schedule', '日程'],
          ['proactive', '追踪'],
          ['attention', '审批'],
          ['system', '系统'],
        ];
        function ProfileActivityPage({ onBack, onSummary }) {
          const [loading, setLoading] = useState(true);
          const [loadingMore, setLoadingMore] = useState(false);
          const [error, setError] = useState('');
          const [filterOpen, setFilterOpen] = useState(false);
          const [category, setCategory] = useState('');
          const [data, setData] = useState({ attention: [], active: [], scheduled: [], history: [], next_cursor: null, has_more: false });
          const [busyAction, setBusyAction] = useState('');
          const [confirmKey, setConfirmKey] = useState('');
          const [openMenuId, setOpenMenuId] = useState('');
          const confirmTimerRef = useRef(null);
          const loadActivity = async ({ cat = category, before = null, append = false, silent = false } = {}) => {
            if (!silent) {
              if (append) setLoadingMore(true);
              else setLoading(true);
            }
            setError('');
            try {
              const qs = new URLSearchParams({ limit: '30' });
              if (cat) qs.set('category', cat);
              if (before) {
                qs.set('bucket', 'history');
                qs.set('before', before);
              }
              const res = await fetch('api/personal-agent/request', {
                method: 'POST', credentials: 'same-origin', cache: 'no-store',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ method: 'GET', path: `/api/v1/activity?${qs.toString()}` }),
              });
              if (!res.ok) throw new Error(`活动加载失败（${res.status}）`);
              const body = await res.json();
              if (!cat && body?.summary) onSummary?.(body.summary);
              if (append) {
                setData(prev => ({
                  ...prev,
                  history: [...prev.history, ...(body.history ?? [])],
                  next_cursor: body.next_cursor ?? null,
                  has_more: Boolean(body.has_more),
                }));
              } else {
                setData({
                  attention: body.attention ?? [],
                  active: body.active ?? [],
                  scheduled: body.scheduled ?? [],
                  history: body.history ?? [],
                  next_cursor: body.next_cursor ?? null,
                  has_more: Boolean(body.has_more),
                });
              }
            } catch (err) {
              setError(err?.message || '活动加载失败，请重试');
            } finally {
              setLoading(false);
              setLoadingMore(false);
            }
          };
          useEffect(() => {
            setOpenMenuId('');
            setConfirmKey('');
            void loadActivity({ cat: category });
          }, [category]);
          useEffect(() => {
            if (!openMenuId) return;
            const onDocClick = () => { setOpenMenuId(''); setConfirmKey(''); };
            const onKeyDown = event => { if (event.key === 'Escape') { event.stopPropagation(); setOpenMenuId(''); setConfirmKey(''); } };
            window.addEventListener('click', onDocClick);
            window.addEventListener('keydown', onKeyDown, true);
            return () => {
              window.removeEventListener('click', onDocClick);
              window.removeEventListener('keydown', onKeyDown, true);
            };
          }, [openMenuId]);
          useEffect(() => {
            const onUpdated = () => void loadActivity({ cat: category, silent: true });
            window.addEventListener('pa-activity-updated', onUpdated);
            return () => {
              window.removeEventListener('pa-activity-updated', onUpdated);
              clearTimeout(confirmTimerRef.current);
            };
          }, [category]);
          const handleAction = async (item, act) => {
            const key = `${item.id}:${act.id}`;
            if (act.danger && confirmKey !== key) {
              setConfirmKey(key);
              clearTimeout(confirmTimerRef.current);
              confirmTimerRef.current = setTimeout(() => setConfirmKey(''), 3500);
              return;
            }
            clearTimeout(confirmTimerRef.current);
            setConfirmKey('');
            setBusyAction(key);
            setError('');
            try {
              const res = await fetch('api/personal-agent/request', {
                method: 'POST', credentials: 'same-origin', cache: 'no-store',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({
                  method: 'POST',
                  path: `/api/v1/activity/${encodeURIComponent(item.id)}/action`,
                  body: { action: act.id },
                }),
              });
              if (!res.ok) {
                let code = '';
                try { code = (await res.json())?.error || ''; } catch {}
                throw new Error(code ? `操作失败（${code}）` : `操作失败（${res.status}）`);
              }
              const body = await res.json();
              if (body?.summary) onSummary?.(body.summary);
              setOpenMenuId('');
              await loadActivity({ cat: category, silent: true });
            } catch (err) {
              setError(err?.message || '操作失败，请重试');
            } finally {
              setBusyAction('');
            }
          };
          const toggleMenu = id => {
            setConfirmKey('');
            setOpenMenuId(prev => (prev === id ? '' : id));
          };
          const renderCard = item => h(ActivityCard, {
            key: item.id,
            item,
            menuOpen: openMenuId === item.id,
            onToggleMenu: toggleMenu,
            busyAction,
            confirmKey,
            onAction: handleAction,
          });
          const historyGroups = groupHistoryByDate(data.history);
          const isEmpty = !loading && !data.attention.length && !data.active.length && !data.scheduled.length && !data.history.length;
          return h('div', { className: 'dot-activity-page' },
            h('div', { className: 'dot-description-header' },
              h('button', { type: 'button', className: 'dot-description-back', 'aria-label': '返回', onClick: onBack },
                h('svg', { viewBox: '0 0 256 256', width: 18, height: 18, fill: 'currentColor', 'aria-hidden': true },
                  h('path', { d: 'M165.66,202.34a8,8,0,0,1-11.32,11.32l-80-80a8,8,0,0,1,0-11.32l80-80a8,8,0,0,1,11.32,11.32L91.31,128Z' }))),
              h('h2', { id: 'personal-agent-text-title' }, t('activity')),
              h('button', {
                type: 'button',
                className: `dot-activity-filter-btn${filterOpen || category ? ' is-active' : ''}`,
                'aria-label': '筛选活动',
                'aria-expanded': filterOpen,
                onClick: () => setFilterOpen(v => !v),
              }, h('svg', { viewBox: '0 0 256 256', width: 17, height: 17, fill: 'currentColor', 'aria-hidden': true },
                h('path', { d: 'M40,80a8,8,0,0,1,8-8H208a8,8,0,0,1,0,16H48A8,8,0,0,1,40,80Zm168,40H72a8,8,0,0,0,0,16H208a8,8,0,0,0,0-16Zm-32,48H104a8,8,0,0,0,0,16h72a8,8,0,0,0,0-16Z' })))),
            filterOpen && h('div', { className: 'dot-activity-filters', role: 'tablist', 'aria-label': '活动分类筛选' },
              ACTIVITY_FILTERS.map(([key, label]) => h('button', {
                key: key || 'all',
                type: 'button',
                role: 'tab',
                'aria-selected': category === key,
                className: `dot-activity-filter-pill${category === key ? ' is-selected' : ''}`,
                onClick: () => setCategory(key),
              }, label))),
            error && h('div', { className: 'dot-activity-error', role: 'alert' }, error),
            h('div', { className: 'dot-activity-body' },
              loading && h('div', { className: 'dot-activity-empty' }, '加载中…'),
              !loading && data.attention.length > 0 && h('section', { className: 'dot-activity-section' },
                h('div', { className: 'dot-activity-section-label is-attention' }, `待处理（${data.attention.length}）`),
                data.attention.map(renderCard)),
              !loading && data.active.length > 0 && h('section', { className: 'dot-activity-section' },
                h('div', { className: 'dot-activity-section-label' }, `进行中（${data.active.length}）`),
                data.active.map(renderCard)),
              !loading && data.scheduled.length > 0 && h('section', { className: 'dot-activity-section' },
                h('div', { className: 'dot-activity-section-label' }, `计划中（${data.scheduled.length}）`),
                data.scheduled.map(renderCard)),
              !loading && historyGroups.map(group => h('section', { key: group.label, className: 'dot-activity-section' },
                h('div', { className: 'dot-activity-section-label' }, group.label),
                group.items.map(renderCard))),
              !loading && data.has_more && data.next_cursor && h('button', {
                type: 'button',
                className: 'dot-activity-load-more',
                disabled: loadingMore,
                onClick: () => void loadActivity({ cat: category, before: data.next_cursor, append: true }),
              }, loadingMore ? '加载中…' : '加载更多'),
              isEmpty && h('div', { className: 'dot-activity-empty' }, '暂无活动记录')));
        }

        function ProfileDialog({ open, onClose, profile, onSaved, paused = false, pausing = false, activitySummary = null, onActivitySummary, onTogglePause }) {
          const [page, setPage] = useState('profile');
          const [navDir, setNavDir] = useState('root');
          const [textEditing, setTextEditing] = useState(false);
          const fileInput = useRef(null);
          const nameInput = useRef(null);
          const pending = useRef(false);
          const cancelName = useRef(false);
          const [editing, setEditing] = useState(false);
          const [draft, setDraft] = useState(profile.botName);
          const [saving, setSaving] = useState(false);
          const [error, setError] = useState('');
          useEffect(() => { if (editing) { nameInput.current.focus(); nameInput.current.select(); } }, [editing]);
          async function save(patch) {
            if (pending.current) return false;
            pending.current = true; setSaving(true); setError('');
            try {
              const response = await fetch('api/personal-agent/desktop-ui/config', {
                method: 'PATCH', credentials: 'same-origin',
                headers: { 'content-type': 'application/json' }, body: JSON.stringify(patch),
              });
              if (response.status === 404) return;
        if (!response.ok) throw new Error(`保存失败（${response.status}），请重试`);
              onSaved(await response.json());
              return true;
            } catch (error) { console.error(error); setError(error.message); return false; }
            finally { pending.current = false; setSaving(false); }
          }
          async function saveName() {
            if (cancelName.current) return;
            if (!draft.trim()) { setError('名称不能为空'); return; }
            if (draft === profile.botName || await save({ botName: draft })) setEditing(false);
          }
          async function prepareAvatarDataUrl(file) {
            const rawUrl = await new Promise((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(reader.result);
              reader.onerror = () => reject(new Error('图片读取失败，请重试'));
              reader.readAsDataURL(file);
            });
            const image = new Image();
            image.src = rawUrl;
            try { await image.decode(); }
            catch { throw new Error('图片无法打开，请选择有效图片'); }
            // Keep small GIFs (possibly animated) intact when already under backend 1MB data-URL limit.
            if (file.type === 'image/gif' && rawUrl.length <= 900 * 1024) return rawUrl;
            try {
              const canvas = document.createElement('canvas');
              const ctx2d = canvas.getContext?.('2d');
              if (ctx2d && image.naturalWidth > 0 && image.naturalHeight > 0) {
                const target = 256;
                canvas.width = target;
                canvas.height = target;
                const side = Math.min(image.naturalWidth, image.naturalHeight);
                const sx = Math.floor((image.naturalWidth - side) / 2);
                const sy = Math.floor((image.naturalHeight - side) / 2);
                ctx2d.drawImage(image, sx, sy, side, side, 0, 0, target, target);
                for (const mime of ['image/webp', 'image/jpeg', 'image/png']) {
                  const out = canvas.toDataURL(mime, 0.88);
                  if (out && out.startsWith(`data:${mime};base64,`) && out.length <= 900 * 1024) return out;
                }
              }
            } catch {}
            if (rawUrl.length > 900 * 1024) throw new Error('图片压缩后仍过大，请换一张更小的图片');
            return rawUrl;
          }
          async function upload(event) {
            const file = event.target.files?.[0]; event.target.value = '';
            if (!file) return;
            setError('');
            if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type)) {
              setError('请选择 PNG、JPEG、WebP 或 GIF 图片'); return;
            }
            if (file.size > 10 * 1024 * 1024) { setError('图片请小于 10 MB'); return; }
            setSaving(true);
            try {
              const url = await prepareAvatarDataUrl(file);
              const accentColor = await extractAccentFromImageUrl(url);
              await save({ avatarUrl: url, accentColor });
            } catch (error) { console.error(error); setError(error.message); }
            finally { setSaving(false); }
          }
          const dialog = useRef(null);
          useEffect(() => {
            const node = dialog.current;
            if (open) { setPage('profile'); setNavDir('root'); setTextEditing(false); setError(''); node.showModal(); }
            else node.close();
          }, [open]);
          return h('dialog', {
            ref: dialog, className: 'personal-agent-profile-dialog',
            'aria-labelledby': page !== 'profile' ? 'personal-agent-text-title' : 'personal-agent-profile-title', onClose,
            onCancel: event => { if (textEditing || saving) event.preventDefault(); },
            onClick: event => {
              if (textEditing || saving || event.target !== event.currentTarget) return;
              const box = event.currentTarget.getBoundingClientRect();
              if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.current.close();
            },
            style: { boxSizing: 'border-box', width: 'min(316px, calc(100vw - 48px))',
              position: 'fixed', top: 'max(62px, var(--dsh-frame-overlay-top, 62px))', right: 24, bottom: 'auto', left: 'auto',
              height: 'auto', minHeight: 240, maxWidth: 'none', maxHeight: 'min(580px, calc(100dvh - max(62px, var(--dsh-frame-overlay-top, 62px)) - 24px))', overflowY: page === 'profile' ? 'auto' : 'hidden',
              padding: 0, margin: 0, border: '1px solid color-mix(in srgb, var(--dsw-alias-label-primary) 9%, transparent)', borderRadius: 18,
              background: 'var(--dsw-alias-bg-layer-2)', color: 'var(--dsw-alias-label-primary)',
              boxShadow: '0 12px 36px light-dark(rgba(15, 23, 42, 0.12), rgba(0, 0, 0, 0.48)), 0 2px 8px light-dark(rgba(15, 23, 42, 0.06), rgba(0, 0, 0, 0.28))' },
          }, h('style', null, `
            .personal-agent-profile-dialog::backdrop { background: transparent; }
            .personal-agent-profile-dialog { font-size: 14px; --pa-ease-out: cubic-bezier(0.22, 1, 0.36, 1); --pa-ease-snappy: cubic-bezier(0.2, 0, 0, 1); }
            .personal-agent-profile-dialog[open] { display: flex; flex-direction: column; transform-origin: top right; animation: pa-dialog-in 240ms var(--pa-ease-out) both; }
            @keyframes pa-dialog-in { from { opacity: 0; transform: translate3d(0, -8px, 0) scale(0.96); } to { opacity: 1; transform: translate3d(0, 0, 0) scale(1); } }
            @keyframes pa-nav-push { from { opacity: 0; transform: translate3d(14px, 0, 0); } to { opacity: 1; transform: translate3d(0, 0, 0); } }
            @keyframes pa-nav-pop { from { opacity: 0; transform: translate3d(-12px, 0, 0); } to { opacity: 1; transform: translate3d(0, 0, 0); } }
            @keyframes pa-fade-in { from { opacity: 0; transform: translate3d(0, 4px, 0); } to { opacity: 1; transform: translate3d(0, 0, 0); } }
            @keyframes pa-slide-down-in { from { opacity: 0; transform: translate3d(0, -6px, 0); } to { opacity: 1; transform: translate3d(0, 0, 0); } }
            @keyframes pa-pop-in { from { opacity: 0; transform: translate3d(0, -4px, 0) scale(0.94); } to { opacity: 1; transform: translate3d(0, 0, 0) scale(1); } }
            @keyframes pa-dot-pulse { 0%, 100% { box-shadow: 0 0 0 0 color-mix(in srgb, currentColor 42%, transparent); opacity: 1; } 60% { box-shadow: 0 0 0 4px color-mix(in srgb, currentColor 0%, transparent); opacity: .75; } }
            .pa-dialog-stage { display: flex; flex-direction: column; flex: 1; min-height: 0; }
            .pa-dialog-stage.is-push { animation: pa-nav-push 220ms var(--pa-ease-out) both; }
            .pa-dialog-stage.is-pop { animation: pa-nav-pop 200ms var(--pa-ease-out) both; }
            .personal-agent-profile-dialog button { font-family: inherit; }
            .dot-profile-close-btn { display: grid; place-items: center; width: 30px; height: 30px; padding: 0; border: 0; border-radius: 50%; background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; transition: background 150ms ease, color 150ms ease, transform 120ms var(--pa-ease-snappy); }
            .dot-profile-close-btn:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
            .dot-profile-close-btn:active { transform: scale(0.91); }
            .dot-profile-avatar-edit { transition: transform 160ms var(--pa-ease-out), background 150ms ease, box-shadow 150ms ease; }
            .dot-profile-avatar-edit:hover:not(:disabled) { transform: scale(1.08); box-shadow: 0 2px 6px light-dark(rgba(0,0,0,.12), rgba(0,0,0,.4)); }
            .dot-profile-avatar-edit:active:not(:disabled) { transform: scale(0.92); }
            .dot-description-page { position: relative; height: auto; min-height: 240px; max-height: min(500px, calc(100dvh - max(62px, var(--dsh-frame-overlay-top, 62px)) - 26px)); display: flex; flex-direction: column; }
            .dot-description-header { flex: none; display: grid; grid-template-columns: 32px 1fr 32px; align-items: center; padding: 12px 14px 6px; }
            .dot-description-header h2 { margin: 0; font-size: 14px; font-weight: 600; text-align: center; }
            .dot-description-back { display: grid; place-items: center; width: 32px; height: 32px; border: 0; border-radius: 50%; background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; transition: background 150ms ease, color 150ms ease, transform 120ms var(--pa-ease-snappy); }
            .dot-description-back:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
            .dot-description-back:active:not(:disabled) { transform: scale(0.91); }
            .dot-description-body { display: flex; flex: 1; min-height: 0; flex-direction: column; padding: 6px 16px 16px; }
            .dot-description-text, .dot-description-editor { box-sizing: border-box; width: 100%; padding: 10px 12px; font: inherit; font-size: 13.5px; line-height: 1.65; color: inherit; text-align: left; white-space: pre-wrap; overflow-wrap: anywhere; }
            .dot-description-text { display: flex; flex-direction: column; align-items: flex-start; justify-content: flex-start; flex: 0 1 auto; min-height: 120px; max-height: 360px; overflow-y: auto; overscroll-behavior: contain; cursor: text; border-radius: 12px; background: transparent; border: 1px solid transparent; scrollbar-gutter: stable; transition: opacity 150ms ease; }
            .dot-description-text[data-empty] { color: var(--dsw-alias-label-tertiary); }
            .dot-description-edit-area { position: relative; display: flex; flex: 1; min-height: 168px; max-height: 360px; box-sizing: border-box; padding-bottom: 48px; border: 1px solid var(--dsw-alias-state-business-primary); border-radius: 12px; background: transparent; overflow: hidden; box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-state-business-primary) 10%, transparent); animation: pa-fade-in 180ms var(--pa-ease-out) both; }
            .dot-description-editor { display: block; height: 100%; min-height: 120px; overflow-y: auto; overscroll-behavior: contain; scrollbar-gutter: stable; border: 0; border-radius: 0; background: transparent; resize: none; outline: none; }
            .dot-description-save { position: absolute; right: 10px; bottom: 10px; display: grid; place-items: center; width: 32px; height: 32px; padding: 0; border: 0; border-radius: 50%; background: var(--dsw-alias-state-business-primary); color: #fff; cursor: pointer; box-shadow: 0 2px 6px color-mix(in srgb, var(--dsw-alias-state-business-primary) 24%, transparent); transition: filter 150ms ease, transform 150ms var(--pa-ease-out); }
            .dot-description-save:hover:not(:disabled) { filter: brightness(1.06); transform: scale(1.05); }
            .dot-description-save:active:not(:disabled) { transform: scale(0.92); }
            .dot-description-save:disabled { opacity: .5; cursor: default; }
            .dot-description-error { flex: none; margin-top: 8px; color: var(--dsw-alias-label-error, #c33); font-size: 12px; line-height: 1.45; }
            .dot-description-error:empty { display: none; }
            .dot-profile-options { display: grid; gap: 3px; padding: 4px 12px 12px; }
            .dot-profile-option { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 42px; box-sizing: border-box; padding: 9px 12px; border: 0; border-radius: 10px; background: transparent; color: var(--dsw-alias-label-primary); font: inherit; text-align: left; transition: background 150ms ease, transform 120ms var(--pa-ease-snappy); }
            .dot-profile-option:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
            .dot-profile-option:active:not(:disabled) { transform: scale(0.985); }
            .dot-profile-option-icon, .dot-profile-option-chevron { display: grid; place-items: center; flex: none; color: var(--dsw-alias-label-secondary); transition: transform 180ms var(--pa-ease-out); }
            .dot-profile-option:hover:not(:disabled) .dot-profile-option-chevron { transform: translateX(2px); }
            .dot-profile-option-label { flex: 1; min-width: 0; }
            .dot-profile-option-badge { flex: none; font-size: 11px; line-height: 18px; padding: 0 7px; border-radius: 999px; background: color-mix(in srgb, var(--dsw-alias-state-business-primary, #4d6bfe) 12%, transparent); color: var(--dsw-alias-state-business-primary, #4d6bfe); font-weight: 500; }
            .dot-profile-option-badge.is-attention { background: light-dark(#fef2f2, #3f1d1d); color: light-dark(#c33, #ff8f8f); }
            .dot-activity-page { position: relative; height: auto; min-height: 260px; max-height: min(600px, calc(100dvh - max(62px, var(--dsh-frame-overlay-top, 62px)) - 26px)); display: flex; flex-direction: column; }
            .dot-activity-filter-btn { display: grid; place-items: center; width: 32px; height: 32px; border: 0; border-radius: 50%; background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; transition: background 150ms ease, color 150ms ease, transform 120ms var(--pa-ease-snappy); }
            .dot-activity-filter-btn:hover, .dot-activity-filter-btn.is-active { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
            .dot-activity-filter-btn:active { transform: scale(0.91); }
            .dot-activity-filters { flex: none; display: flex; flex-wrap: wrap; gap: 6px; padding: 10px 16px 6px; animation: pa-slide-down-in 200ms var(--pa-ease-out) both; }
            .dot-activity-filter-pill { border: 0; border-radius: 999px; padding: 3px 10px; font-size: 12px; line-height: 18px; background: color-mix(in srgb, var(--dsw-alias-label-primary) 6%, transparent); color: var(--dsw-alias-label-secondary); cursor: pointer; transition: background 160ms ease, color 160ms ease, transform 120ms var(--pa-ease-snappy); }
            .dot-activity-filter-pill:active { transform: scale(0.95); }
            .dot-activity-filter-pill.is-selected { background: var(--dsw-alias-label-primary); color: var(--dsw-alias-bg-layer-2); font-weight: 500; }
            .dot-activity-error { flex: none; margin: 8px 16px 4px; padding: 6px 10px; border-radius: 10px; background: light-dark(#fef2f2, #3a1f1f); color: var(--dsw-alias-label-error, #c33); font-size: 12px; line-height: 1.45; animation: pa-fade-in 180ms var(--pa-ease-out) both; }
            .dot-activity-body { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 6px 16px 68px; scrollbar-gutter: stable; }
            .dot-activity-section { margin-bottom: 14px; }
            .dot-activity-section:last-child { margin-bottom: 0; }
            .dot-activity-section-label { font-size: 12px; font-weight: 500; color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); padding: 4px 2px 6px; }
            .dot-activity-section-label.is-attention { color: light-dark(#c33, #ff8f8f); }
            .dot-activity-card { position: relative; display: flex; align-items: flex-start; gap: 11px; padding: 11px 2px; border-bottom: 1px solid color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent); }
            .dot-activity-card.is-menu-open { z-index: 15; }
            .dot-activity-card:last-child { border-bottom: 0; }
            .dot-activity-card-icon { flex: none; width: 38px; height: 38px; margin-top: 1px; border-radius: 10px; display: grid; place-items: center; background: light-dark(#ffffff, #25262b); color: light-dark(#64748b, #94a3b8); border: 1px solid color-mix(in srgb, var(--dsw-alias-label-primary) 8%, transparent); box-shadow: 0 1px 3px light-dark(#0000000d, #00000036); transition: transform 180ms var(--pa-ease-out), box-shadow 180ms ease; }
            .dot-activity-card:hover .dot-activity-card-icon { transform: translateY(-1px); box-shadow: 0 3px 8px light-dark(#00000012, #00000048); }
            .dot-activity-card-icon.is-schedule { color: light-dark(#f97316, #fb923c); }
            .dot-activity-card-icon.is-proactive { color: light-dark(#2563eb, #60a5fa); }
            .dot-activity-card-icon.is-task { color: light-dark(#059669, #34d399); }
            .dot-activity-card-icon.is-system { color: light-dark(#7c3aed, #a78bfa); }
            .dot-activity-card-icon.is-attention { color: light-dark(#e11d48, #fb7185); }
            .dot-activity-card-icon.is-error { color: light-dark(#dc2626, #f87171); }
            .dot-activity-card-icon.is-muted { color: light-dark(#64748b, #94a3b8); }
            .dot-activity-card-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
            .dot-activity-card-title-row { display: flex; align-items: center; gap: 6px; min-width: 0; }
            .dot-activity-card-title { font-size: 13.5px; font-weight: 600; line-height: 1.35; color: var(--dsw-alias-label-primary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
            .dot-activity-status-dot { flex: none; width: 7px; height: 7px; border-radius: 50%; background: var(--dsw-alias-state-business-primary, #4d6bfe); color: var(--dsw-alias-state-business-primary, #4d6bfe); animation: pa-dot-pulse 2s ease-in-out infinite; }
            .dot-activity-status-dot.is-attention { background: light-dark(#e11d48, #fb7185); color: light-dark(#e11d48, #fb7185); }
            .dot-activity-card-desc { font-size: 12.5px; line-height: 1.48; color: var(--dsw-alias-label-secondary); display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; overflow-wrap: anywhere; }
            .dot-activity-more-wrap { position: relative; flex: none; margin-top: -2px; }
            .dot-activity-more-btn { display: grid; place-items: center; width: 28px; height: 28px; padding: 0; border: 0; border-radius: 8px; background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; transition: background 150ms ease, color 150ms ease, transform 120ms var(--pa-ease-snappy); }
            .dot-activity-more-btn:hover, .dot-activity-more-btn.is-open { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
            .dot-activity-more-btn:active { transform: scale(0.91); }
            .dot-activity-menu { position: absolute; right: 0; top: calc(100% + 4px); z-index: 25; min-width: 132px; padding: 4px; border-radius: 12px; background: var(--dsw-alias-bg-layer-2, light-dark(#fff, #232428)); border: 1px solid color-mix(in srgb, var(--dsw-alias-label-primary) 10%, transparent); box-shadow: 0 8px 24px light-dark(#0000001e, #00000066); display: flex; flex-direction: column; gap: 2px; transform-origin: top right; animation: pa-pop-in 160ms var(--pa-ease-out) both; }
            .dot-activity-menu-item { display: flex; align-items: center; gap: 8px; width: 100%; box-sizing: border-box; padding: 7px 10px; border: 0; border-radius: 8px; background: transparent; color: var(--dsw-alias-label-primary); font-size: 13px; line-height: 18px; text-align: left; white-space: nowrap; cursor: pointer; transition: background 130ms ease, transform 110ms var(--pa-ease-snappy), color 130ms ease; }
            .dot-activity-menu-item:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
            .dot-activity-menu-item:active:not(:disabled) { transform: scale(0.98); }
            .dot-activity-menu-item:disabled { opacity: .5; cursor: default; }
            .dot-activity-menu-item.is-danger { color: light-dark(#dc2626, #f87171); }
            .dot-activity-menu-item.is-confirming { background: light-dark(#dc2626, #b91c1c); color: #fff; font-weight: 500; }
            .dot-activity-menu-icon { display: grid; place-items: center; flex: none; opacity: .88; }
            .dot-activity-menu-label { flex: 1; min-width: 0; }
            .dot-activity-load-more { display: block; width: 100%; margin-top: 8px; padding: 8px 12px; border: 1px solid color-mix(in srgb, var(--dsw-alias-label-primary) 12%, transparent); border-radius: 10px; background: transparent; color: var(--dsw-alias-label-secondary); font-size: 12.5px; cursor: pointer; transition: background 150ms ease, color 150ms ease, transform 120ms var(--pa-ease-snappy); }
            .dot-activity-load-more:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
            .dot-activity-load-more:active:not(:disabled) { transform: scale(0.985); }
            .dot-activity-empty { padding: 36px 12px; text-align: center; font-size: 13px; color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); }
            .dot-profile-name-editor { border: 1px solid transparent; border-radius: var(--dsw-radius-sm); outline: none; box-shadow: none; font-family: inherit; font-weight: 500; line-height: 24px; transition: border-color 150ms ease; }
            .dot-profile-name-editor:focus { border-color: var(--dsw-alias-state-business-primary); background: transparent; outline: none; box-shadow: none; }
            .personal-agent-profile-dialog button:focus-visible { outline: 1px solid var(--dsw-alias-state-business-primary); outline-offset: 2px; }
            @media (prefers-reduced-motion: reduce) {
              .personal-agent-profile-dialog[open], .pa-dialog-stage, .dot-description-edit-area, .dot-activity-filters, .dot-activity-error, .dot-activity-status-dot, .dot-activity-menu { animation: none !important; }
              .personal-agent-profile-dialog * { transition: none !important; }
            }
          `),
          page === 'activity'
            ? h('div', { key: 'stage-activity', className: `pa-dialog-stage${navDir === 'push' ? ' is-push' : ''}` },
                h(ProfileActivityPage, { onBack: () => { setNavDir('pop'); setPage('profile'); setError(''); }, onSummary: onActivitySummary }))
            : page !== 'profile' ? h('div', { key: `stage-${page}`, className: `pa-dialog-stage${navDir === 'push' ? ' is-push' : ''}` },
                h(ProfileTextPage, { key: page, title: t(page), field: page === 'description' ? 'botDescription' : 'customInstructions', value: (page === 'description' ? profile.botDescription : profile.customInstructions) || '', onBack: () => { setTextEditing(false); setNavDir('pop'); setPage('profile'); setError(''); }, onSave: save, saving, error, editing: textEditing, setEditing: setTextEditing }))
            : h('div', { key: 'stage-profile', className: `pa-dialog-stage${navDir === 'pop' ? ' is-pop' : ''}` },
          h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 14px 4px 16px' } },
            h('h2', { id: 'personal-agent-profile-title', style: { margin: 0, fontSize: 13.5, fontWeight: 600, color: 'var(--dsw-alias-label-secondary)' } }, t('profile')),
            h('button', { type: 'button', className: 'dot-profile-close-btn', 'aria-label': t('close'), onClick: () => dialog.current.close() },
              h('svg', { viewBox: '0 0 256 256', width: 17, height: 17, fill: 'currentColor', 'aria-hidden': true },
                h('path', { d: 'M205.66,194.34a8,8,0,0,1-11.32,11.32L128,139.31,61.66,205.66a8,8,0,0,1-11.32-11.32L116.69,128,50.34,61.66A8,8,0,0,1,61.66,50.34L128,116.69l66.34-66.35a8,8,0,0,1,11.32,11.32L139.31,128Z' })))),
          h('div', { style: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, padding: '6px 20px 18px', position: 'relative' } },
            h('div', { style: { position: 'relative', width: 64, height: 64, opacity: saving ? 0.6 : 1, transition: 'opacity .15s ease' } },
              h(Avatar, { url: profile.avatarUrl, size: 64 }),
              h('input', { ref: fileInput, type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif', hidden: true, onChange: upload }),
              h('button', { type: 'button', className: 'dot-profile-avatar-edit', 'aria-label': '修改头像', 'aria-invalid': !!error, disabled: saving,
                onClick: () => fileInput.current.click(),
                style: { position: 'absolute', right: -2, bottom: -2, display: 'grid', placeItems: 'center',
                  width: 24, height: 24, padding: 0, border: '1px solid color-mix(in srgb, var(--dsw-alias-label-primary) 12%, transparent)', outline: error ? '1px solid var(--dsw-alias-label-error, currentColor)' : 'none', borderRadius: '50%', cursor: 'pointer',
                  background: 'var(--dsw-alias-bg-layer-2)', color: 'inherit' } },
                h('svg', { viewBox: '0 0 256 256', width: 14, height: 14, fill: 'currentColor', 'aria-hidden': true },
                  h('path', { d: 'M227.31,73.37,182.63,28.68a16,16,0,0,0-22.63,0L36.69,152A15.86,15.86,0,0,0,32,163.31V208a16,16,0,0,0,16,16H92.69A15.86,15.86,0,0,0,104,219.31L227.31,96a16,16,0,0,0,0-22.63ZM92.69,208H48V163.31l88-88L180.69,120ZM192,108.68,147.31,64l24-24L216,84.68Z' })))),
            editing ? h('input', { ref: nameInput, className: 'dot-profile-name-editor', value: draft, 'aria-label': 'Bot名称', 'aria-invalid': !!error, disabled: saving,
              onChange: event => setDraft(event.target.value), onBlur: saveName,
              onKeyDown: event => {
                if (event.nativeEvent.isComposing) return;
                if (event.key === 'Enter') { event.preventDefault(); void saveName(); }
                if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); cancelName.current = true; setEditing(false); setError(''); }
              },
              style: { boxSizing: 'border-box', width: 144, maxWidth: '100%', outline: error ? '1px solid var(--dsw-alias-label-error, currentColor)' : undefined, opacity: saving ? 0.6 : 1, textAlign: 'center', fontSize: 18, padding: '4px 8px', color: 'inherit', background: 'transparent' },
            }) : h('button', { type: 'button', 'aria-label': '修改名称', disabled: saving,
              onClick: () => { cancelName.current = false; setDraft(profile.botName); setError(''); setEditing(true); },
              style: { border: 0, padding: '4px 8px', background: 'transparent', color: 'inherit', fontSize: 18, lineHeight: '24px', fontWeight: 500, opacity: saving ? 0.6 : 1, cursor: 'text', maxWidth: '100%', overflowWrap: 'anywhere' },
            }, profile.botName),
            error && h('div', { role: 'alert', style: { color: 'var(--dsw-alias-label-error, #c33)', fontSize: 12, textAlign: 'center', lineHeight: '18px', maxWidth: '100%', overflowWrap: 'anywhere' } }, error)),
          h('div', { className: 'dot-profile-options' },
            [['description', ReferenceIconRegular, { kind: 'file', size: 18 }], ['customCommands', IconCodeOutlineRegular, { size: 18 }],
              ['activity', IconClockOutlineRegular, { size: 18 }],
              [paused ? 'start' : 'pause', paused ? IconPlayOutlineRegular : IconPauseOutlineRegular, { size: 18 }]].map(([key, Icon, props]) => {
              const isPauseAction = key === 'pause' || key === 'start';
              const isEnabled = ['description', 'customCommands', 'activity'].includes(key) || isPauseAction;
              const activityBadge = key === 'activity' && activitySummary
                ? (activitySummary.attention_count > 0
                  ? { text: `${activitySummary.attention_count} 待处理`, attention: true }
                  : activitySummary.active_count > 0
                    ? { text: `${activitySummary.active_count} 进行中`, attention: false }
                    : null)
                : null;
              return h('button', {
                key, type: 'button', className: 'dot-profile-option',
                'aria-disabled': !isEnabled || (isPauseAction && pausing),
                disabled: isPauseAction && pausing,
                style: key === 'start' ? { color: 'var(--dsw-alias-state-business-primary)', cursor: 'pointer' } : isEnabled ? { cursor: 'pointer' } : undefined,
                onClick: isPauseAction
                  ? () => void onTogglePause?.()
                  : ['description', 'customCommands', 'activity'].includes(key) ? () => { setNavDir('push'); setPage(key); setError(''); } : undefined,
              },
                h('span', { className: 'dot-profile-option-icon', 'aria-hidden': true, style: key === 'start' ? { color: 'inherit' } : undefined }, h(Icon, props)),
                h('span', { className: 'dot-profile-option-label' }, isPauseAction && pausing ? (paused ? '启动中…' : '暂停中…') : t(key)),
                activityBadge && h('span', { className: `dot-profile-option-badge${activityBadge.attention ? ' is-attention' : ''}` }, activityBadge.text),
                !isPauseAction && h('span', { className: 'dot-profile-option-chevron', 'aria-hidden': true }, h(IconChevronRightOutlineRegular, { size: 16 })));
            }))));


        }
        const BOT_STATE_OUTCOME_DWELL_MS = 4000;
        const BOT_STATE_WORKING_DEBOUNCE_MS = 250;
        function detectNewOutcome(prev, next) {
          if (!prev || !next) return null;
          if (prev.instance_id && next.instance_id && prev.instance_id !== next.instance_id) return null;
          if (prev.work !== 'working' || next.work !== 'idle') return null;
          const latest = Array.isArray(next.outcomes) ? next.outcomes[0] : null;
          if (!latest) return null;
          const prevLatest = Array.isArray(prev.outcomes) ? prev.outcomes[0] : null;
          if (prevLatest && prevLatest.kind === latest.kind && prevLatest.id === latest.id && prevLatest.status === latest.status && prevLatest.finished_at === latest.finished_at) {
            return null;
          }
          return latest;
        }
        function mapBotStateToVisual(state, { stale = false, recentOutcome = null } = {}) {
          if (stale) {
            return { key: 'stale', emoji: '🔌', motion: 'none', label: '连接暂时中断', details: ['状态快照可能不是最新，正在重连'] };
          }
          if (!state || typeof state !== 'object') return null;
          if (state.runtime?.status === 'faulted') {
            return { key: 'faulted', emoji: '⚠️', motion: 'pulse', label: '运行实例异常', details: state.runtime?.fault ? [String(state.runtime.fault)] : [] };
          }
          const blockers = Array.isArray(state.attention?.blockers) ? state.attention.blockers : [];
          const bgActive = Array.isArray(state.background?.active) ? state.background.active : [];
          const bgRunning = bgActive.filter(t => t.status === 'running');
          const fgActive = state.foreground?.active ?? null;
          const fgRunning = state.foreground?.status === 'running' && fgActive;

          const isPaused = Boolean(state.runtime?.paused);
          const withPauseHint = details => (isPaused ? [...details, '已暂停（正在等待当前任务安全收尾）'] : details);
          if (blockers.length > 0) {
            const details = blockers.slice(0, 3).map(b => (
              b.kind === 'approval' ? `待审批：${b.summary || b.tool}` : `待回复：${b.subject || '后台任务'}`
            ));
            if (fgRunning) details.push('前台同步处理中');
            if (bgRunning.length > 0) details.push(`另有 ${bgRunning.length} 个后台任务运行中`);
            return {
              key: 'waiting_user',
              emoji: '👀',
              motion: 'peek',
              label: blockers.length > 1 ? `待你确认（${blockers.length} 项）` : '待你确认',
              details: withPauseHint(details),
            };
          }
          if (fgRunning) {
            const phase = fgActive.phase || 'unknown';
            const toolCount = Number(fgActive.active_tool_count ?? 0);
            const details = [];
            if (bgRunning.length > 0) details.push(`另有 ${bgRunning.length} 个后台任务运行中`);
            if (phase === 'running_tools') {
              return {
                key: 'fg_running_tools',
                emoji: '🛠️',
                motion: 'wiggle',
                label: toolCount > 1 ? `正在调用工具（${toolCount} 个）` : '正在调用工具',
                details: withPauseHint(details),
              };
            }
            if (phase === 'generating') {
              return {
                key: 'fg_generating',
                emoji: '💬',
                motion: 'pulse',
                label: '正在组织回复',
                details: withPauseHint(details),
              };
            }
            return {
              key: 'fg_preparing',
              emoji: '💭',
              motion: 'pulse',
              label: '正在准备…',
              details: withPauseHint(details),
            };
          }
          if (bgRunning.length > 0) {
            const details = bgRunning.slice(0, 3).map(t => t.subject || '后台任务');
            return {
              key: 'bg_running',
              emoji: '⚙️',
              motion: 'spin',
              label: bgRunning.length > 1 ? `后台处理中（${bgRunning.length} 个任务）` : '后台处理中',
              details: withPauseHint(details),
            };
          }
          if (isPaused) {
            return {
              key: 'paused',
              emoji: '⏸️',
              motion: 'none',
              label: '已暂停',
              details: ['自动提醒、主动巡检与新对话已暂停'],
            };
          }
          if (state.work === 'queued') {
            const total = Number(state.foreground?.queued_count ?? 0) + Number(state.background?.queued_count ?? 0);
            return {
              key: 'queued',
              emoji: '⏳',
              motion: 'pulse',
              label: total > 1 ? `排队处理中（${total} 项）` : '排队处理中',
              details: [],
            };
          }
          if (recentOutcome) {
            const title = recentOutcome.subject ? `「${recentOutcome.subject}」` : '';
            if (recentOutcome.status === 'failed') {
              return { key: 'outcome_failed', emoji: '❌', motion: 'none', label: `${title}执行失败`, details: recentOutcome.reason ? [recentOutcome.reason] : [] };
            }
            if (recentOutcome.status === 'unconfirmed') {
              return { key: 'outcome_unconfirmed', emoji: '❓', motion: 'none', label: '结果待确认', details: [] };
            }
            return { key: 'outcome_completed', emoji: '✨', motion: 'sparkle', label: `${title}已完成`, details: [] };
          }
          return null;
        }
        function BotNamePill({ botName, visual }) {
          return h('div', { className: 'pa-bot-name-pill', 'data-state-key': visual?.key ?? 'idle' },
            h('span', { className: `pa-pill-emoji-slot${visual ? ' is-active' : ''}`, 'aria-hidden': !visual },
              visual && h('span', {
                key: `${visual.key}:${visual.emoji}`,
                className: `pa-pill-emoji-roll pa-emoji-${visual.motion || 'none'}`,
                role: 'img',
                'aria-label': visual.label,
              }, visual.emoji)),
            h('span', { className: 'pa-bot-name-text' }, botName),
            visual && h('div', { className: 'pa-pill-tooltip', role: 'status', 'aria-live': 'polite' },
              h('div', { className: 'pa-pill-tooltip-title' }, visual.label),
              visual.details?.length > 0 && h('div', { className: 'pa-pill-tooltip-details' },
                visual.details.map((line, i) => h('div', { key: i }, line)))));
        }
        function DotPanel({ renderSlot }) {
          const panelRef = useRef(null);
          const headerRef = useRef(null);
          useEffect(() => {
            const observer = new ResizeObserver(() => {
              panelRef.current?.style.setProperty('--pa-header-height', `${headerRef.current.offsetHeight}px`);
            });
            observer.observe(headerRef.current);
            return () => observer.disconnect();
          }, []);
          const workspaceId = 'pa-main';
          const [state, setState] = useState({});
          const [attempt, setAttempt] = useState(0);
          const [profile, setProfile] = useState({ botName, avatarUrl: '' });
          const [profileOpen, setProfileOpen] = useState(false);
          const [profileLoading, setProfileLoading] = useState(true);
          const [botState, setBotState] = useState(null);
          const [stateStale, setStateStale] = useState(false);
          const [recentOutcome, setRecentOutcome] = useState(null);
          const [visibleVisual, setVisibleVisual] = useState(null);
          const [activitySummary, setActivitySummary] = useState(null);
          const [pausing, setPausing] = useState(false);
          const botPaused = Boolean(botState?.runtime?.paused ?? profile.paused);
          const togglePause = async () => {
            if (pausing) return;
            setPausing(true);
            const nextPaused = !botPaused;
            try {
              const res = await fetch('api/personal-agent/request', {
                method: 'POST', credentials: 'same-origin', cache: 'no-store',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ method: 'POST', path: nextPaused ? '/api/v1/bot/pause' : '/api/v1/bot/resume', body: {} }),
              });
              if (res.ok) {
                const data = await res.json();
                const confirmed = Boolean(data?.paused);
                setProfile(prev => ({ ...prev, paused: confirmed }));
                window.dispatchEvent(new CustomEvent('pa-bot-state', { detail: { type: 'paused', paused: confirmed } }));
                window.dispatchEvent(new CustomEvent('pa-bot-state', { detail: { type: 'connected' } }));
              }
            } catch {}
            finally { setPausing(false); }
          };
          const botStateRef = useRef(null);
          const outcomeTimerRef = useRef(null);
          const debounceTimerRef = useRef(null);
          const profileLoadedRef = useRef(false);
          const profileRevRef = useRef(0);
          const accentBackfilledUrlRef = useRef('');
          useEffect(() => {
            const abort = new AbortController();
            const applyState = next => {
              if (!next || typeof next !== 'object') return;
              const prev = botStateRef.current;
              if (prev && prev.instance_id && next.instance_id && prev.instance_id === next.instance_id && Number(next.revision ?? 0) <= Number(prev.revision ?? 0)) {
                return;
              }
              const newlyFinished = detectNewOutcome(prev, next);
              botStateRef.current = next;
              setStateStale(false);
              setBotState(next);
              if (newlyFinished) {
                setRecentOutcome(newlyFinished);
                clearTimeout(outcomeTimerRef.current);
                outcomeTimerRef.current = setTimeout(() => setRecentOutcome(null), BOT_STATE_OUTCOME_DWELL_MS);
              } else if (next.work !== 'idle') {
                clearTimeout(outcomeTimerRef.current);
                setRecentOutcome(null);
              }
            };
            const fetchState = async () => {
              try {
                const res = await fetch('api/personal-agent/request', {
                  method: 'POST', credentials: 'same-origin', cache: 'no-store', signal: abort.signal,
                  headers: { 'content-type': 'application/json' },
                  body: JSON.stringify({ method: 'GET', path: '/api/v1/state' }),
                });
                if (!res.ok) return;
                applyState(await res.json());
              } catch {}
            };
            const onBus = event => {
              const detail = event?.detail;
              if (!detail) return;
              if (detail.type === 'state') applyState(detail.state);
              else if (detail.type === 'connected') { setStateStale(false); void fetchState(); }
              else if (detail.type === 'stale') setStateStale(true);
            };
            void fetchState();
            const fetchActivitySummary = async () => {
              try {
                const res = await fetch('api/personal-agent/request', {
                  method: 'POST', credentials: 'same-origin', cache: 'no-store', signal: abort.signal,
                  headers: { 'content-type': 'application/json' },
                  body: JSON.stringify({ method: 'GET', path: '/api/v1/activity?limit=1' }),
                });
                if (!res.ok) return;
                const body = await res.json();
                if (body?.summary) setActivitySummary(body.summary);
              } catch {}
            };
            const onActivityUpdated = event => {
              const summary = event?.detail?.summary;
              if (summary && typeof summary === 'object') setActivitySummary(summary);
              else void fetchActivitySummary();
            };
            void fetchActivitySummary();
            window.addEventListener('pa-bot-state', onBus);
            window.addEventListener('pa-activity-updated', onActivityUpdated);
            window.addEventListener('focus', fetchState);
            window.addEventListener('focus', fetchActivitySummary);
            return () => {
              abort.abort();
              clearTimeout(outcomeTimerRef.current);
              window.removeEventListener('pa-bot-state', onBus);
              window.removeEventListener('pa-activity-updated', onActivityUpdated);
              window.removeEventListener('focus', fetchState);
              window.removeEventListener('focus', fetchActivitySummary);
            };
          }, []);
          useEffect(() => {
            const nextVisual = mapBotStateToVisual(botState, { stale: stateStale, recentOutcome });
            clearTimeout(debounceTimerRef.current);
            const isTransientWork = nextVisual && ['fg_preparing', 'fg_generating', 'fg_running_tools', 'queued'].includes(nextVisual.key);
            if (!visibleVisual && isTransientWork) {
              debounceTimerRef.current = setTimeout(() => setVisibleVisual(nextVisual), BOT_STATE_WORKING_DEBOUNCE_MS);
              return () => clearTimeout(debounceTimerRef.current);
            }
            setVisibleVisual(nextVisual);
            return () => clearTimeout(debounceTimerRef.current);
          }, [botState, stateStale, recentOutcome]);
          useEffect(() => {
            const request = new AbortController();
            const refresh = async () => {
              if (!profileLoadedRef.current) setProfileLoading(true);
              const rev = profileRevRef.current;
              try {
                const result = await fetch('api/personal-agent/desktop-ui/config', {
                  credentials: 'same-origin', cache: 'no-store', signal: request.signal,
                });
                if (!result.ok) throw new Error(`Dot profile: HTTP ${result.status}`);
                const next = await result.json();
                if (request.signal.aborted || profileRevRef.current !== rev) return;
                profileLoadedRef.current = true;
                syncName(next.botName);
                setProfile(prev => (
                  prev.botName === next.botName &&
                  prev.avatarUrl === next.avatarUrl &&
                  prev.botDescription === next.botDescription &&
                  prev.customInstructions === next.customInstructions &&
                  prev.accentColor === next.accentColor
                ) ? prev : next);
              } catch (error) {
                if (error.name !== 'AbortError') console.error('Dot profile load failed', error);
              } finally { if (!request.signal.aborted) setProfileLoading(false); }
            };
            void refresh();
            window.addEventListener('focus', refresh);
            return () => { request.abort(); window.removeEventListener('focus', refresh); };
          }, []);
          useEffect(() => {
            const avatarUrl = profile.avatarUrl;
            if (!avatarUrl || profile.accentColor || accentBackfilledUrlRef.current === avatarUrl) return;
            accentBackfilledUrlRef.current = avatarUrl;
            let cancelled = false;
            void extractAccentFromImageUrl(avatarUrl).then(async accentColor => {
              if (cancelled) return;
              profileRevRef.current += 1;
              setProfile(prev => (prev.avatarUrl === avatarUrl && !prev.accentColor ? { ...prev, accentColor } : prev));
              try {
                await fetch('api/personal-agent/desktop-ui/config', {
                  method: 'PATCH', credentials: 'same-origin', cache: 'no-store',
                  headers: { 'content-type': 'application/json' },
                  body: JSON.stringify({ accentColor }),
                });
              } catch {}
            });
            return () => { cancelled = true; };
          }, [profile.avatarUrl, profile.accentColor]);
          useEffect(() => {
            let active = true;
            if (workspaceId !== undefined) {
              setState({ workspaceId });
              void connect(workspaceId).then(
                reference => { if (active) setState({ workspaceId, reference }); },
                error => { if (active) setState({ workspaceId, error }); },
              );
            }
            return () => { active = false; };
          }, [workspaceId, attempt]);
          const current = state.workspaceId === workspaceId ? state : {};
          const chatUI = {
            async onSend({ content, client_message_id, attachment_ids, quote }) {
              await api('/api/v1/chat/messages', { content, client_message_id, attachment_ids, ...(quote ? { quote } : {}) });
            },
            async onReact({ message_id, emoji }) {
              await api('/api/v1/chat/reactions', { message_id, emoji, sender: 'user' });
              window.dispatchEvent(new Event('pa-message'));
            },
          };
          const body = () => renderSlot('personalAgent.composer', { sessionId: current.reference?.sessionId, loadState: current, onReload: () => setAttempt(value => value + 1), chatUI });
          const accentStyle = resolveAccentStyle(profile.accentColor);
          return h('div', {
            ref: panelRef, className: 'pa-dot-panel', 'aria-label': label(), 'data-accent': profile.accentColor || undefined,
            style: { position: 'relative', isolation: 'isolate', display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0, minHeight: 0, height: '100%', ...accentStyle },
          }, h('style', null, `
            .pa-dot-panel {
              --pa-ease-out: cubic-bezier(0.22, 1, 0.36, 1);
              --pa-ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1);
              --pa-ease-snappy: cubic-bezier(0.2, 0, 0, 1);
            }
            @keyframes pa-msg-send {
              from { opacity: 0; transform: translate3d(0, 12px, 0) scale(0.95); }
              to { opacity: 1; transform: translate3d(0, 0, 0) scale(1); }
            }
            @keyframes pa-msg-recv {
              from { opacity: 0; transform: translate3d(0, 10px, 0) scale(0.985); }
              to { opacity: 1; transform: translate3d(0, 0, 0) scale(1); }
            }
            @keyframes pa-typing-in {
              from { opacity: 0; transform: translate3d(0, 8px, 0) scale(0.92); }
              to { opacity: 1; transform: translate3d(0, 0, 0) scale(1); }
            }
            @keyframes pa-react-pop {
              from { opacity: 0; transform: scale(0.76); }
              to { opacity: 1; transform: scale(1); }
            }
            @keyframes pa-pop-in {
              from { opacity: 0; transform: translate3d(0, -4px, 0) scale(0.94); }
              to { opacity: 1; transform: translate3d(0, 0, 0) scale(1); }
            }
            @keyframes pa-panel-up-in {
              from { opacity: 0; transform: translateX(-50%) translate3d(0, 8px, 0) scale(0.98); }
              to { opacity: 1; transform: translateX(-50%) translate3d(0, 0, 0) scale(1); }
            }
            @keyframes pa-pill-in {
              from { opacity: 0; transform: translateX(-50%) translate3d(0, 8px, 0) scale(0.92); }
              to { opacity: 1; transform: translateX(-50%) translate3d(0, 0, 0) scale(1); }
            }
            @keyframes pa-slide-down-in {
              from { opacity: 0; transform: translate3d(0, -6px, 0); }
              to { opacity: 1; transform: translate3d(0, 0, 0); }
            }
            @keyframes pa-toast-in {
              from { opacity: 0; transform: translate3d(0, 8px, 0) scale(0.985); }
              to { opacity: 1; transform: translate3d(0, 0, 0) scale(1); }
            }
            @keyframes pa-dot-pulse {
              0%, 100% { box-shadow: 0 0 0 0 color-mix(in srgb, currentColor 42%, transparent); opacity: 1; }
              60% { box-shadow: 0 0 0 4px color-mix(in srgb, currentColor 0%, transparent); opacity: .75; }
            }
            @keyframes pa-pill-working-glow {
              0%, 100% { box-shadow: 0 1px 6px light-dark(#00000014, #00000040), 0 0 0 0 color-mix(in srgb, var(--pa-accent, #4d6bfe) 26%, transparent); }
              50% { box-shadow: 0 2px 10px light-dark(#0000001a, #00000050), 0 0 0 3.5px color-mix(in srgb, var(--pa-accent, #4d6bfe) 14%, transparent); }
            }
            @keyframes pa-pill-attention-glow {
              0%, 100% { box-shadow: 0 1px 6px light-dark(#00000014, #00000040), 0 0 0 0 light-dark(rgba(225, 29, 72, 0.28), rgba(251, 113, 133, 0.3)); }
              50% { box-shadow: 0 2px 10px light-dark(#0000001a, #00000050), 0 0 0 4px light-dark(rgba(225, 29, 72, 0.12), rgba(251, 113, 133, 0.14)); }
            }
            .pa-dot-panel [data-conversation-content][data-content-phase] [data-composer-seat] {
              background: linear-gradient(to bottom,
                transparent 0px,
                color-mix(in srgb, var(--dsw-alias-bg-base) 8%, transparent) 16px,
                color-mix(in srgb, var(--dsw-alias-bg-base) 28%, transparent) 36px,
                color-mix(in srgb, var(--dsw-alias-bg-base) 56%, transparent) 60px,
                color-mix(in srgb, var(--dsw-alias-bg-base) 82%, transparent) 86px,
                color-mix(in srgb, var(--dsw-alias-bg-base) 96%, transparent) 108px,
                var(--dsw-alias-bg-base) 132px);
              padding-top: calc(var(--pa-notice-reserve, 44px) + 8px);
            }


.pa-conversation-shell { --pa-notice-reserve: max(44px, var(--pa-notice-height, 0px)); }

/* Archived Electron scroll-to-bottom pill and Phosphor caret-down (MIT).
   Position in the shell overlay so scrolling and composer growth do not move it. */
.pa-scroll-to-bottom-pill { position: absolute; bottom: calc(var(--pa-composer-height, 180px) - var(--pa-notice-reserve, 44px)); left: 50%; transform: translateX(-50%); z-index: 6; display: inline-flex; align-items: center; justify-content: center; gap: 5px; height: 30px; min-width: 48px; padding: 0 14px; border: 0; border-radius: 999px; background: light-dark(#fff,#1b1b1b); backdrop-filter: blur(12px); box-shadow: 0 2px 8px light-dark(#00000024,#00000060); color: light-dark(#1b2028,#fff); cursor: pointer; animation: pa-pill-in 220ms var(--pa-ease-out) both; transition: transform 180ms var(--pa-ease-out), background 150ms ease, box-shadow 180ms ease; }
.pa-scroll-to-bottom-pill:hover { background: light-dark(#fff,#2b2f37); box-shadow: 0 4px 14px light-dark(#00000028,#00000068); transform: translateX(-50%) translateY(-1.5px); }
.pa-scroll-to-bottom-pill:active { transform: translateX(-50%) scale(0.95); }
.pa-scroll-to-bottom-pill:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary, #4d6bfe); outline-offset: 3px; }
.pa-scroll-to-bottom-pill svg { width: 15px; height: 15px; opacity: .78; }
.pa-scroll-to-bottom-dot { width: 6px; height: 6px; border-radius: 999px; background: var(--dsw-alias-state-business-primary, #2563eb); color: var(--dsw-alias-state-business-primary, #2563eb); animation: pa-dot-pulse 2s ease-in-out infinite; }

/* Archived chat interaction presentation, adapted to plugin-local classes. */
.pa-chat-entry { margin: 16px 0; }
.pa-chat-entry:last-child { margin-bottom: 0; }
.pa-chat-entry, .pa-message-group { grid-template-columns: minmax(0, 1fr); }
.pa-message-group { position: relative; box-sizing: border-box; }
.pa-chat-entry[data-enter='send'] .pa-message-group { transform-origin: bottom right; animation: pa-msg-send 320ms var(--pa-ease-out) both; }
.pa-chat-entry[data-enter='recv'] .pa-message-group { transform-origin: bottom left; animation: pa-msg-recv 340ms var(--pa-ease-out) both; }
.pa-message-bubble { position: relative; isolation: isolate; overflow-x: clip; overflow-wrap: anywhere; transition: box-shadow 200ms ease; }
.pa-message-bubble:focus { outline: none; }
.pa-message-markdown, .pa-message-markdown > div { min-width: 0; max-width: 100%; overflow-wrap: anywhere; }
.pa-message-markdown :is(p, li, blockquote, h1, h2, h3, h4, h5, h6) { min-width: 0; max-width: 100%; overflow-wrap: anywhere; }
.pa-message-markdown :is(pre, table) { box-sizing: border-box; max-width: 100%; overflow-x: auto; }
.pa-message-markdown table { display: block; }
.pa-message-markdown :not(pre) > code { white-space: break-spaces; overflow-wrap: anywhere; }
.pa-message-markdown .katex-display { max-width: 100%; overflow-x: auto; overflow-y: hidden; }
.pa-message-markdown .katex { display: inline-block; max-width: 100%; overflow-x: auto; overflow-y: hidden; vertical-align: middle; }
.pa-message-markdown img { max-width: 100%; height: auto; }
/* Anchor actions to the text bubble; attachment-only messages use their attachment stack. */
.pa-feedback { position: relative; display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px; min-width: 0; max-width: 100%; }
.pa-quote-mark { flex: none; width: 13px; height: 11px; color: var(--pa-accent-ink, light-dark(#2563eb,#60a5fa)); }
/* Halve the card gap after the quote without changing the toolbar spacing. */
.pa-composer-quote { margin-bottom: -6px; display: flex; align-items: center; gap: 8px; min-width: 0; height: 28px; padding: 2px 6px; border-radius: 10px; background: transparent; animation: pa-slide-down-in 200ms var(--pa-ease-out) both; }
.pa-composer-quote span { flex: 1; min-width: 0; }
.pa-composer-quote span, .pa-sent-quote span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12.5px; line-height: 20px; }
.pa-composer-quote button { display: grid; place-items: center; flex-shrink: 0; border: 0; border-radius: 50%; background: transparent; color: inherit; width: 20px; height: 20px; cursor: pointer; transition: background 140ms ease, transform 120ms var(--pa-ease-snappy); }
.pa-composer-quote button:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
.pa-composer-quote button:active:not(:disabled) { transform: scale(0.88); }
.pa-sent-quote { box-sizing: border-box; min-width: 0; display: inline-flex; align-items: center; gap: 6px; max-width: min(100%,520px); padding: 5px 10px; border: 0; border-radius: 10px; background: light-dark(#0f172a0b,#ffffff12); color: var(--dsw-alias-label-secondary); text-align: left; cursor: pointer; transition: background 150ms ease, transform 120ms var(--pa-ease-snappy); }
.pa-sent-quote:hover { background: light-dark(#0f172a12,#ffffff1c); }
.pa-sent-quote:active { transform: scale(0.985); }
.pa-reactions { position: absolute; top: calc(100% - 7px); z-index: 4; display: flex; gap: 4px; }
.pa-reactions[data-author='user'] { right: 10px; }
.pa-reactions[data-author='assistant'] { left: 10px; }
.pa-reaction-pill { display: inline-flex; align-items: center; gap: 3px; height: 22px; padding: 0 7px; border: 0; border-radius: 999px; background: light-dark(#fff,#1b1b1b); color: var(--dsw-alias-label-primary); font-size: 13px; box-shadow: 0 2px 6px #0002; cursor: pointer; animation: pa-react-pop 280ms var(--pa-ease-spring) both; transition: transform 150ms var(--pa-ease-snappy), background 160ms ease, box-shadow 160ms ease; }
.pa-reaction-pill:hover:not(:disabled) { transform: translateY(-1px); box-shadow: 0 3px 10px #0002; }
.pa-reaction-pill:active:not(:disabled) { transform: scale(0.92); }
.pa-reaction-pill[aria-pressed='true'] { background: color-mix(in srgb, var(--pa-accent, #2563eb) 14%, light-dark(#fff, #1b1b1b)); outline: 1px solid color-mix(in srgb, var(--pa-accent, #2563eb) 42%, transparent); }
.pa-reaction-pill small { font-size: 11px; }
.pa-message-actions { position: absolute; top: 50%; transform: translateY(-50%); }
.pa-message-actions[data-author='user'] { right: calc(100% + 4px); }
.pa-message-actions[data-author='assistant'] { left: calc(100% + 4px); }
.pa-message-actions > button { opacity: 0; border: 0; border-radius: 8px; background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; width: 28px; height: 28px; font-size: 20px; transition: opacity 160ms var(--pa-ease-out), background 140ms ease, color 140ms ease, transform 120ms var(--pa-ease-snappy); }
.pa-message-actions > button:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.pa-message-actions > button:active { transform: scale(0.9); }
.pa-chat-entry:hover .pa-message-actions > button, .pa-message-actions:focus-within > button { opacity: 1; }
.pa-message-menu { position: fixed; inset: auto; margin: 0; width: 204px; padding: 4px; border: 1px solid light-dark(#0001,#fff2); border-radius: 16px; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); box-shadow: 0 8px 28px light-dark(#00000024,#00000060); transform-origin: top center; }
.pa-message-menu:popover-open { animation: pa-pop-in 180ms var(--pa-ease-out) both; }
.pa-emoji-picker, .pa-message-menu-row { display: flex; }
.pa-message-menu button { display: flex; justify-content: center; align-items: center; gap: 8px; flex: 1; height: 36px; padding: 0; border: 0; border-radius: 10px; background: transparent; color: inherit; cursor: pointer; transition: background 140ms ease, transform 130ms var(--pa-ease-snappy); }
.pa-emoji-picker button { font-size: 19px; transition: background 140ms ease, transform 170ms var(--pa-ease-spring); }
.pa-emoji-picker button:hover:not(:disabled) { transform: scale(1.18); }
.pa-emoji-picker button:active:not(:disabled) { transform: scale(0.9); }
.pa-message-menu-row button:active:not(:disabled) { transform: scale(0.96); }
.pa-message-menu button:hover:not(:disabled) { background: light-dark(#0001,#fff1); }
.pa-message-menu button:disabled { opacity: .4; cursor: default; }
.pa-delivery { display: block; width: 100%; text-align: right; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 18px; opacity: 0; transform: translateY(-2px); transition: opacity 260ms var(--pa-ease-out), transform 260ms var(--pa-ease-out); }
.pa-delivery[data-visible] { opacity: 1; transform: translateY(0); }
.pa-delivery[data-state='failed'], .pa-delivery[data-state='unconfirmed'] { color: light-dark(#c33,#ff9999); }
.pa-typing { display: inline-flex; align-items: center; justify-content: center; width: 64px; height: 40px; margin-top: 12px; border-radius: 20px; background: light-dark(#fff,#1b1b1b); box-shadow: 0 2px 8px light-dark(#0000001c,#00000055); transform-origin: bottom left; animation: pa-typing-in 240ms var(--pa-ease-out) both; }
.pa-typing span { display: flex; gap: 5px; }
.pa-typing i { width: 6px; height: 6px; border-radius: 50%; background: var(--dsw-alias-label-secondary); opacity: .4; animation: pa-typing-bounce 1.35s infinite ease-in-out; }
.pa-typing i:nth-child(2) { animation-delay: .18s; }
.pa-typing i:nth-child(3) { animation-delay: .36s; }
@keyframes pa-typing-bounce { 0%, 65%, 100% { transform: translateY(0) scale(0.88); opacity: .4; } 30% { transform: translateY(-3.5px) scale(1.08); opacity: 1; } }
@media (hover: none) { .pa-message-actions > button { opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .pa-typing i { animation: none; } }
/* Scoped attachment presentation; archived card geometry and semantic palette. */
.pa-message-attachment { max-width: 100%; min-width: 0; }
            /* DSH InputBar.module.css presentation layer, MIT; see licenses/deepseek.txt. */
.pa-native-card {
  box-sizing: border-box;
  position: relative;
  display: flex;
  flex-direction: column;

  gap: 12px;
  width: 100%;
  max-width: var(--dsh-composer-card-max-width);
  padding-top: 8px;

  border: 0;
  --dsw-elevation-stroke-color: var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-panel);
  background: var(--dsw-specific-input-major);
  box-shadow: var(--dsw-elevation-soft);

  font-size: var(--dsh-content-font-size, 14px);
  line-height: calc(24px + var(--dsh-content-font-delta, 0px));

  --dsh-scrollbar-thumb: var(--dsw-alias-scrollbar-bg-l2);
  --dsh-scrollbar-thumb-hover: var(--dsw-alias-scrollbar-hover-l2);
}
.pa-native-input {
  box-sizing: border-box;

  min-height: 36px;
  padding: 4px 8px 0 14px;
  font-family: var(--dsw-font-family);
  font-size: inherit;
  line-height: inherit;
  white-space: pre-wrap;
  word-break: break-word;
  overflow-wrap: anywhere;
  outline: none;
  color: var(--dsw-alias-label-primary);

  caret-color: var(--dsw-alias-state-business-primary);
}
.pa-native-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 4px 8px 8px;
  min-width: 0;

  container-type: inline-size;
}
.pa-native-add {
  display: grid;
  place-items: center;
  flex: none;
  width: 32px;
  height: 32px;
  border: none;
  border-radius: 999px;
  corner-shape: round;
  background: var(--dsw-specific-selector);
  color: var(--dsw-alias-label-primary);
  cursor: pointer;
  transition: background-color 150ms ease, transform 140ms var(--pa-ease-snappy), opacity 150ms ease;
}
.pa-native-add svg { transition: transform 220ms var(--pa-ease-out); }
.pa-native-add[aria-expanded='true'] svg { transform: rotate(45deg); }
.pa-native-add:active:not(:disabled) { transform: scale(0.92); }
.pa-native-primary {
  display: grid;
  place-items: center;
  flex: none;
  width: 32px;
  height: 32px;
  border: none;
  border-radius: 999px;
  corner-shape: round;
  background: var(--dsw-alias-button-info-fill);

  color: var(--dsw-alias-label-on-color);
  cursor: pointer;
  transition: background-color 160ms ease, transform 180ms var(--pa-ease-spring), opacity 160ms ease, box-shadow 180ms ease;
}
.pa-native-primary:active:not(:disabled) { transform: scale(0.91); }
.pa-native-card { margin: 0 auto; transition: box-shadow 200ms var(--pa-ease-out), outline-color 180ms ease; }
.pa-native-card:focus-within { outline: 1px solid var(--dsw-alias-state-business-primary); }
.pa-native-input { width: calc(100% - 4px); height: 36px; max-height: var(--dsh-composer-text-max-height, 336px); resize: none; border: 0; background: transparent; display: block; overflow-y: auto; }
.pa-native-input::placeholder { color: var(--dsw-alias-label-caption); }
.pa-native-primary { margin-left: 0; }
.pa-native-model { margin-left: auto; min-width: 0; max-width: 45%; }
.pa-extension-panel { position: absolute; z-index: 8; bottom: calc(100% - 36px); left: 50%; transform: translateX(-50%); box-sizing: border-box; width: calc(100% - 32px); max-width: var(--dsh-composer-card-max-width); padding: 12px; border: 1px solid var(--dsw-alias-border-main); border-radius: 14px; background: var(--dsw-alias-bg-l2, light-dark(#fff,#252629)); box-shadow: 0 8px 24px light-dark(#0000001c,#00000055); transform-origin: bottom center; animation: pa-panel-up-in 200ms var(--pa-ease-out) both; }
.pa-extension-heading { font-size: 12px; color: var(--dsw-alias-label-secondary); }
.pa-extension-option { display: flex; align-items: center; justify-content: space-between; width: 100%; padding: 10px; border: 0; border-radius: 10px; background: transparent; color: var(--dsw-alias-label-primary); text-align: left; cursor: pointer; font: inherit; transition: background 140ms ease, transform 120ms var(--pa-ease-snappy); }
.pa-extension-option:hover, .pa-extension-option:focus-visible { background: var(--dsw-alias-interactive-bg-hover); }
.pa-extension-option:active:not(:disabled) { transform: scale(0.99); }
.pa-extension-caption { display: flex; align-items: center; gap: 8px; }
.pa-extension-option small { color: var(--dsw-alias-label-secondary); font-size: 12px; }
.pa-extension-empty { padding: 16px 8px; font-size: 13px; color: var(--dsw-alias-label-secondary); }
.pa-native-add:disabled { opacity: .5; cursor: default; }
.pa-native-primary:disabled { opacity: .4; cursor: default; transform: scale(0.96); }
@media (hover: hover) {
  .pa-native-add:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover-solid); }
  .pa-native-primary:hover:not(:disabled) { background: var(--dsw-alias-button-info-hover); transform: scale(1.05); }
}
            .pa-message-markdown { min-width: 0; white-space: normal; }
            .pa-message-markdown > div { font: inherit; color: inherit; }
            .pa-message-markdown :is(p, h1, h2, h3, h4, h5, h6, ul, ol, blockquote, pre, hr, table) { margin: 0; }
            .pa-message-markdown > div > * + * { margin-top: 8px; }
            .pa-message-markdown > div > :is(h1, h2, h3, h4, h5, h6) + * { margin-top: 4px; }
            .pa-message-markdown > div > * + :is(h1, h2, h3, h4, h5, h6) { margin-top: 12px; }
            .pa-message-markdown :is(h1, h2, h3, h4, h5, h6) { font: inherit; font-weight: 600; text-wrap: pretty; }
            .pa-message-markdown :is(h1, h2) { font-size: 1.05em; }
            .pa-message-markdown strong { font-weight: 600; }
            .pa-message-markdown :is(ul, ol) { padding-left: 1.4em; }
            .pa-message-markdown li + li, .pa-message-markdown li > :is(ul, ol), .pa-message-markdown li > p + p { margin-top: 7px; }
            .pa-message-markdown a { text-decoration: underline; text-underline-offset: 3px; text-decoration-thickness: 1px; }
            .pa-message-markdown blockquote { padding: 0 0 0 12px; border-left: 1px solid currentColor; color: inherit; }
            .pa-message-markdown code { font-family: ui-monospace, 'SFMono-Regular', Consolas, monospace; font-size: .9em; padding: 1px 4px; border-radius: 4px; background: light-dark(#00000008, #ffffff0c); }
            .pa-message-markdown pre { max-width: 100%; overflow-x: auto; padding: 9px 11px; border-radius: 8px; background: light-dark(#00000008, #ffffff0c); white-space: pre; font-size: .9em; line-height: 1.55; tab-size: 4; text-wrap: nowrap; }
            .pa-message-markdown pre code { padding: 0; background: transparent; font-size: inherit; line-height: inherit; }
            .pa-message-markdown table { border-collapse: collapse; font-size: inherit; }
            .pa-message-markdown :is(th, td) { padding: 4px 9px; border: 1px solid light-dark(#00000020, #ffffff30); text-align: start; }
            .pa-message-markdown th { font-weight: 600; }
            .pa-message-markdown hr { border: 0; border-top: 1px solid currentColor; opacity: .25; }
            .pa-conversation-shell { --dsh-composer-side-clearance: 16px; --dsh-composer-card-max-width: calc(var(--dsh-chat-user-width, clamp(680px, calc(var(--dsh-conversation-column-width, 0px) * 0.64), 920px)) + 32px); }
            /* Preserve the embedded width and sticky composer layout. */
            .pa-conversation-shell [data-conversation-content] {
              --dsh-chat-content-width: var(--dsh-chat-user-width, clamp(680px, calc(var(--dsh-conversation-column-width, 0px) * 0.64), 920px));
              --dsh-composer-card-max-width: calc(var(--dsh-chat-content-width) + 32px);
              --dsh-composer-side-clearance: 16px;
            }
            .pa-loading-transcript { position: absolute; inset: 0 2px var(--pa-composer-height, 180px) 0; padding: var(--pa-header-height, 180px) 16px 0; overflow: hidden; pointer-events: none; }
            .pa-conversation-skeleton { max-width: var(--dsh-composer-card-max-width); width: 100%; margin: 0 auto; }
            .pa-notice-position { position: absolute; z-index: 11; bottom: calc(var(--pa-composer-height, 180px) - var(--pa-notice-reserve, 44px)); left: 16px; right: 26px; display: flex; flex-direction: column; gap: 8px; }
            .pa-load-notice { display: flex; align-items: center; gap: 10px; box-sizing: border-box; width: 100%; max-width: var(--dsh-composer-card-max-width); min-height: 44px; margin: 0 auto; padding: 8px 12px 8px 16px; border: 1px solid var(--dsw-alias-border-main); border-radius: 16px; color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-l2, light-dark(#fff, #252629)); box-shadow: 0 2px 10px light-dark(#00000014, #00000036); font-size: 13px; line-height: 20px; animation: pa-toast-in 260ms var(--pa-ease-out) both; }
            .pa-notice-icon { display: flex; align-items: center; justify-content: center; flex: 0 0 18px; color: var(--dsw-alias-label-secondary); }
            .pa-error-notice .pa-notice-icon { color: light-dark(#d84b45, #ff807a); }
            .pa-notice-text { flex: 1; min-width: 0; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; overflow-wrap: anywhere; }
            .pa-notice-action { flex-shrink: 0; min-height: 28px; border: 0; border-radius: 999px; padding: 4px 10px; background: transparent; color: var(--dsw-alias-state-business-primary, #4d6bfe); font: inherit; font-weight: 500; cursor: pointer; transition: background 150ms ease, transform 120ms var(--pa-ease-snappy); }
            .pa-notice-action:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
            .pa-notice-action:active:not(:disabled) { transform: scale(0.95); }
            .pa-notice-action:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary, #4d6bfe); outline-offset: 2px; }
            .pa-notice-action:disabled { opacity: .5; cursor: default; }
            .pa-memory-notice { transition: opacity .6s var(--pa-ease-out), transform .6s var(--pa-ease-out); }
            .pa-memory-notice-fading { opacity: 0; transform: translateY(4px) scale(0.985); pointer-events: none; }
            .dot-skeleton { position: relative; overflow: hidden; background: var(--dsw-alias-bg-layer-3, var(--dsw-alias-bg-layer-2)); }
            .dot-skeleton::after { content: ''; position: absolute; inset: 0; transform: translateX(-100%); background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--dsw-alias-label-secondary) 15%, transparent), transparent); animation: dot-shimmer 1.4s ease-in-out infinite; }
            @keyframes dot-shimmer { to { transform: translateX(100%); } }
            .pa-bot-header-btn > div:first-child { transition: transform 220ms var(--pa-ease-out), box-shadow 220ms var(--pa-ease-out); }
            .pa-bot-header-btn:hover > div:first-child { transform: scale(1.04); box-shadow: 0 4px 14px light-dark(#0000001a, #00000050); }
            .pa-bot-header-btn:active > div:first-child { transform: scale(0.96); }
            .pa-bot-header-btn:hover .pa-bot-name-pill { box-shadow: 0 2px 10px light-dark(#0000001c, #00000050); }
            .pa-bot-header-btn:active .pa-bot-name-pill { transform: scale(0.97); }
            .pa-bot-name-pill { position: relative; display: inline-flex; align-items: center; justify-content: center; box-sizing: border-box; max-width: 100%; padding: 2px 14px; border-radius: 999px; font-size: 16px; font-weight: 500; line-height: 24px; background: light-dark(#ffffff, #1b1b1b); box-shadow: 0 1px 6px light-dark(#00000014, #00000040); text-align: center; transition: padding 240ms var(--pa-ease-out), box-shadow 200ms ease, transform 150ms var(--pa-ease-snappy); }
            .pa-bot-name-pill:is([data-state-key='fg_preparing'], [data-state-key='fg_generating'], [data-state-key='fg_running_tools'], [data-state-key='bg_running'], [data-state-key='queued']) { animation: pa-pill-working-glow 2.2s ease-in-out infinite; }
            .pa-bot-name-pill[data-state-key='waiting_user'] { animation: pa-pill-attention-glow 1.9s ease-in-out infinite; }
            .pa-bot-name-text { overflow-wrap: anywhere; }
            .pa-pill-emoji-slot { display: inline-flex; align-items: center; justify-content: center; width: 0; height: 22px; margin-right: 0; overflow: hidden; opacity: 0; transition: width .24s cubic-bezier(.22,1,.36,1), margin-right .24s cubic-bezier(.22,1,.36,1), opacity .2s ease; }
            .pa-pill-emoji-slot.is-active { width: 20px; margin-right: 6px; opacity: 1; }
            .pa-pill-emoji-roll { display: inline-block; font-size: 15px; line-height: 1; transform-origin: center center; animation: pa-emoji-roll-in .26s cubic-bezier(.22,1,.36,1) both; }
            .pa-pill-emoji-roll.pa-emoji-peek { animation: pa-emoji-roll-in .26s cubic-bezier(.22,1,.36,1) both, pa-emoji-peek 2.2s ease-in-out .3s infinite; }
            .pa-pill-emoji-roll.pa-emoji-wiggle { animation: pa-emoji-roll-in .26s cubic-bezier(.22,1,.36,1) both, pa-emoji-wiggle 1.3s ease-in-out .3s infinite; }
            .pa-pill-emoji-roll.pa-emoji-pulse { animation: pa-emoji-roll-in .26s cubic-bezier(.22,1,.36,1) both, pa-emoji-pulse 1.8s ease-in-out .3s infinite; }
            .pa-pill-emoji-roll.pa-emoji-spin { animation: pa-emoji-roll-in .26s cubic-bezier(.22,1,.36,1) both, pa-emoji-spin 4.5s linear .3s infinite; }
            .pa-pill-emoji-roll.pa-emoji-sparkle { animation: pa-emoji-roll-in .26s cubic-bezier(.22,1,.36,1) both, pa-emoji-sparkle 1.4s ease-in-out .26s 2; }
            @keyframes pa-emoji-roll-in { from { transform: translateY(115%) scale(.82); opacity: 0; } to { transform: translateY(0) scale(1); opacity: 1; } }
            @keyframes pa-emoji-peek { 0%, 100% { transform: translateX(0) scale(1); } 20% { transform: translateX(-1.5px) scale(1.06); } 45% { transform: translateX(1.5px) scale(1.06); } 65% { transform: translateX(0) scale(1); } }
            @keyframes pa-emoji-wiggle { 0%, 100% { transform: rotate(0deg); } 25% { transform: rotate(-12deg); } 75% { transform: rotate(12deg); } }
            @keyframes pa-emoji-pulse { 0%, 100% { opacity: 1; transform: scale(1); } 50% { opacity: .55; transform: scale(.92); } }
            @keyframes pa-emoji-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
            @keyframes pa-emoji-sparkle { 0%, 100% { transform: scale(1); opacity: 1; } 45% { transform: scale(1.22); opacity: .85; } }
            .pa-pill-tooltip { position: absolute; top: calc(100% + 8px); left: 50%; transform: translateX(-50%) translateY(-4px) scale(0.96); transform-origin: top center; min-width: 120px; max-width: 260px; padding: 7px 11px; border-radius: 10px; background: light-dark(#ffffff, #232325); color: var(--dsw-alias-label-primary); border: 1px solid color-mix(in srgb, var(--dsw-alias-label-primary) 10%, transparent); box-shadow: 0 6px 20px light-dark(#00000018, #00000055); font-size: 12px; font-weight: 400; line-height: 1.45; text-align: left; white-space: normal; opacity: 0; pointer-events: none; transition: opacity 180ms var(--pa-ease-out), transform 180ms var(--pa-ease-out); z-index: 30; }
            .pa-bot-name-pill:hover .pa-pill-tooltip, .pa-bot-header-btn:focus-visible .pa-pill-tooltip { opacity: 1; transform: translateX(-50%) translateY(0) scale(1); }
            .pa-pill-tooltip-title { font-weight: 500; white-space: nowrap; }
            .pa-pill-tooltip-details { margin-top: 3px; color: var(--dsw-alias-label-secondary); font-size: 11px; display: grid; gap: 2px; }
            @media (prefers-reduced-motion: reduce) {
              .pa-dot-panel *, .pa-dot-panel *::after { animation: none !important; transition: none !important; }
            }
          `), h('header', {
            ref: headerRef,
            style: { position: 'absolute', inset: '0 0 auto', zIndex: 10, pointerEvents: 'none',
              background: 'linear-gradient(to bottom, var(--dsw-alias-bg-base) 0%, color-mix(in srgb, var(--dsw-alias-bg-base) 96%, transparent) 18%, color-mix(in srgb, var(--dsw-alias-bg-base) 82%, transparent) 36%, color-mix(in srgb, var(--dsw-alias-bg-base) 56%, transparent) 56%, color-mix(in srgb, var(--dsw-alias-bg-base) 28%, transparent) 74%, color-mix(in srgb, var(--dsw-alias-bg-base) 8%, transparent) 90%, transparent 100%)',
              display: 'flex', flexDirection: 'column', alignItems: 'center',
              flexShrink: 0, padding: '48px 24px 72px', gap: 4, textAlign: 'center',
              color: 'var(--dsw-alias-label-primary)' },
          }, profileLoading ? h(ProfileSkeleton, { size: 56 }) : h('button', { type: 'button', className: 'pa-bot-header-btn', 'aria-label': t('profile'), onClick: () => setProfileOpen(true),
            style: { pointerEvents: 'auto', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
              border: 0, padding: 0, background: 'transparent', color: 'inherit', cursor: 'pointer', maxWidth: '100%' } }, h(Avatar, { url: profile.avatarUrl, size: 56 }), h(BotNamePill, { botName: profile.botName, visual: visibleVisual }))),
          h(ProfileDialog, { open: profileOpen, profile, paused: botPaused, pausing, activitySummary, onActivitySummary: setActivitySummary, onTogglePause: togglePause, onSaved: next => { profileRevRef.current += 1; profileLoadedRef.current = true; syncName(next.botName); setProfile(next); }, onClose: () => setProfileOpen(false) }),
          body());
        }
        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main', key: PANEL, locale: NS,
          children: { 'personalAgent.composer': { kind: 'single' } },
        }, DotPanel));
        ctx.slots.inject('personalAgent.composer', () => ctx.slots.register({
          name: 'personalAgent.composer',
          children: { 'personalAgent.error': { kind: 'single' } },
        }, Composer));
        ctx.slots.inject('personalAgent.error', () => ctx.slots.register({ name: 'personalAgent.error' }, ErrorNotice));
        const PA_SETTINGS_CSS = `
@keyframes pa-set-reveal{from{opacity:0;transform:translate3d(0,-6px,0)}to{opacity:1;transform:translate3d(0,0,0)}}
@keyframes pa-set-dot-pulse{0%,100%{box-shadow:0 0 0 0 color-mix(in srgb,currentColor 40%,transparent)}60%{box-shadow:0 0 0 4px color-mix(in srgb,currentColor 0%,transparent)}}
.pa-settings-page{display:flex;flex-direction:column;gap:14px;min-width:0;padding:4px 0 28px;color:var(--dsw-alias-label-primary)}
.pa-set-head{display:flex;flex-direction:column;gap:2px}
.pa-set-title{margin:0;font-size:18px;font-weight:600;line-height:26px;color:var(--dsw-alias-label-primary)}
.pa-set-sub{margin:0;font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary)}
.pa-set-card{display:flex;flex-direction:column;border-radius:var(--dsw-radius-md,12px);border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.16));background:var(--dsw-alias-bg-layer-2,var(--dsw-alias-bg-elevated,transparent));overflow:hidden;transition:border-color 180ms ease}
.pa-set-card-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 16px;border-bottom:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.12))}
.pa-set-card-head-btn{width:100%;border:none;background:transparent;text-align:left;cursor:pointer;color:inherit;font:inherit;border-bottom:none;transition:background 150ms ease}
.pa-set-card-head-btn:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.06))}
.pa-set-card-head-btn[aria-expanded="true"]{border-bottom:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.12))}
.pa-set-card-title-wrap{display:flex;align-items:center;gap:9px;min-width:0}
.pa-set-card-ico{display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:7px;flex:0 0 auto;background:var(--dsw-alias-bg-layer-3,rgba(127,127,127,.09));color:var(--dsw-alias-label-primary)}
.pa-set-card-title{font-size:14px;font-weight:600;line-height:20px;color:var(--dsw-alias-label-primary)}
.pa-set-body{display:flex;flex-direction:column}
.pa-set-reveal{animation:pa-set-reveal 220ms cubic-bezier(.22,1,.36,1) both}
.pa-set-row{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:12px 16px;border-bottom:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.09))}
.pa-set-row:last-child{border-bottom:none}
.pa-set-row-col{display:flex;flex-direction:column;gap:10px;padding:12px 16px;border-bottom:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.09))}
.pa-set-row-col:last-child{border-bottom:none}
.pa-set-row-top{display:flex;align-items:center;justify-content:space-between;gap:16px}
.pa-set-label-wrap{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1 1 auto}
.pa-set-label{font-size:13px;font-weight:500;line-height:19px;color:var(--dsw-alias-label-primary)}
.pa-set-hint{font-size:12px;line-height:17px;color:var(--dsw-alias-label-secondary)}
.pa-set-ctrl{display:flex;align-items:center;gap:8px;flex:0 0 auto;flex-wrap:wrap;justify-content:flex-end}
.pa-set-time-bar{display:flex;align-items:center;gap:10px;padding:8px 12px;border-radius:var(--dsw-radius-sm,8px);background:var(--dsw-alias-bg-layer-1,rgba(127,127,127,.05));border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.12));animation:pa-set-reveal 220ms cubic-bezier(.22,1,.36,1) both}
.pa-set-switch{position:relative;display:inline-flex;align-items:center;width:36px;height:20px;padding:2px;border:none;border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 20%,transparent);cursor:pointer;transition:background 200ms cubic-bezier(.22,1,.36,1);flex:0 0 auto}
.pa-set-switch[aria-checked="true"]{background:var(--dsw-alias-state-business-primary,#007aff)}
.pa-set-switch:disabled{opacity:.5;cursor:default}
.pa-set-switch-knob{width:16px;height:16px;border-radius:999px;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.22);transform:translateX(0);transition:transform 220ms cubic-bezier(.34,1.56,.64,1),width 150ms cubic-bezier(.2,0,0,1)}
.pa-set-switch[aria-checked="true"] .pa-set-switch-knob{transform:translateX(16px)}
.pa-set-switch:active:not(:disabled) .pa-set-switch-knob{width:19px}
.pa-set-switch[aria-checked="true"]:active:not(:disabled) .pa-set-switch-knob{transform:translateX(13px)}
.pa-set-input,.pa-set-select,.pa-set-textarea{box-sizing:border-box;border:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.24));border-radius:var(--dsw-radius-sm,8px);background:var(--dsw-alias-bg-layer-1,transparent);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:18px;padding:5px 9px;outline:none;transition:border-color 160ms ease,box-shadow 160ms ease}
.pa-set-input:focus,.pa-set-select:focus,.pa-set-textarea:focus{border-color:var(--dsw-alias-state-business-primary,#007aff);box-shadow:0 0 0 2px color-mix(in srgb,var(--dsw-alias-state-business-primary,#007aff) 14%,transparent)}
.pa-set-input-num{width:68px;text-align:right}
.pa-set-input-time{width:104px}
.pa-set-textarea{width:100%;min-height:68px;resize:vertical;padding:8px 10px}
.pa-set-btn{display:inline-flex;align-items:center;justify-content:center;gap:5px;height:29px;padding:0 11px;border-radius:var(--dsw-radius-sm,8px);border:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.22));background:var(--dsw-alias-bg-layer-1,transparent);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;font-weight:500;cursor:pointer;white-space:nowrap;transition:background 150ms ease,filter 150ms ease,transform 120ms cubic-bezier(.2,0,0,1)}
.pa-set-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.1))}
.pa-set-btn:active:not(:disabled){transform:scale(.97)}
.pa-set-btn:disabled{opacity:.5;cursor:default}
.pa-set-btn-primary{border-color:transparent;background:var(--dsw-alias-state-business-primary,#007aff);color:#fff}
.pa-set-btn-primary:hover:not(:disabled){filter:brightness(1.06);background:var(--dsw-alias-state-business-primary,#007aff)}
.pa-set-btn-danger{color:var(--dsw-alias-state-error-primary,#d93025);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary,#d93025) 35%,transparent)}
.pa-set-btn-danger:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#d93025) 10%,transparent)}
.pa-set-badge{display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:500;line-height:16px}
.pa-set-badge-ok{background:color-mix(in srgb,#16a34a 14%,transparent);color:#15803d}
.pa-set-badge-warn{background:color-mix(in srgb,#d97706 14%,transparent);color:#b45309}
.pa-set-badge-err{background:color-mix(in srgb,#dc2626 14%,transparent);color:#b91c1c}
.pa-set-badge-muted{background:color-mix(in srgb,var(--dsw-alias-label-primary) 10%,transparent);color:var(--dsw-alias-label-secondary)}
.pa-set-dot{width:6px;height:6px;border-radius:999px;background:currentColor}
.pa-set-badge-ok .pa-set-dot{animation:pa-set-dot-pulse 2.2s ease-in-out infinite}
.pa-set-chevron{display:inline-flex;color:var(--dsw-alias-label-secondary);transition:transform 220ms cubic-bezier(.22,1,.36,1)}
.pa-set-chevron-open{transform:rotate(180deg)}
.pa-set-pair-box{display:flex;flex-direction:column;gap:8px;padding:10px 12px;border-radius:8px;background:var(--dsw-alias-bg-layer-1,rgba(127,127,127,.06));border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.16));animation:pa-set-reveal 220ms cubic-bezier(.22,1,.36,1) both}
.pa-set-pair-url{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary);word-break:break-all;margin:0}
.pa-set-msg{font-size:12px;line-height:17px;animation:pa-set-reveal 180ms cubic-bezier(.22,1,.36,1) both}
.pa-set-msg-ok{color:#15803d}
.pa-set-msg-err{color:var(--dsw-alias-state-error-primary,#d93025)}
@media (prefers-reduced-motion: reduce){.pa-settings-page *{animation:none!important;transition:none!important}}
`;
        function formatSettingsTimestamp(iso) {
          if (!iso) return '尚未整理';
          const d = new Date(iso);
          if (Number.isNaN(d.getTime())) return String(iso);
          const pad = n => String(n).padStart(2, '0');
          return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
        }
        function channelStatusBadge(channel) {
          if (!channel) return { tone: 'muted', text: '未绑定' };
          if (!channel.enabled) return { tone: 'muted', text: '已停用' };
          if (channel.authState === 'auth_required' || channel.authState === 'unverified') return { tone: 'warn', text: '需要验证' };
          if (channel.transportState === 'online' || channel.transportState === 'connected' || channel.transportState === 'polling') return { tone: 'ok', text: '在线' };
          if (channel.lastError) return { tone: 'err', text: '异常' };
          return { tone: 'warn', text: channel.transportState || '离线' };
        }
        function normalizeProactiveForm(data) {
          const d = data?.dispatch_rules ?? data ?? {};
          const qh = d.quietHours && typeof d.quietHours === 'object' ? d.quietHours : {};
          return {
            enabled: d.enabled !== false,
            quietEnabled: qh.enabled !== undefined ? Boolean(qh.enabled) : Boolean(d.quiet_hours),
            quietStart: typeof qh.start === 'string' && qh.start ? qh.start : '23:00',
            quietEnd: typeof qh.end === 'string' && qh.end ? qh.end : '07:00',
            timeZone: typeof qh.timeZone === 'string' && qh.timeZone ? qh.timeZone : 'Asia/Shanghai',
            maxDailyProactive: Number.isInteger(d.max_daily_proactive) ? d.max_daily_proactive : 5,
            sweepIntervalMinutes: Number.isInteger(d.sweep_interval_minutes) ? d.sweep_interval_minutes : 120,
            note: typeof d.note === 'string' ? d.note : '',
          };
        }
        function buildProactivePatch(form) {
          const maxDaily = Math.max(0, Math.min(50, Math.floor(Number(form.maxDailyProactive) || 0)));
          const sweepMin = Math.max(15, Math.min(1440, Math.floor(Number(form.sweepIntervalMinutes) || 120)));
          return {
            enabled: Boolean(form.enabled),
            quietHours: {
              enabled: Boolean(form.quietEnabled),
              start: form.quietStart || '23:00',
              end: form.quietEnd || '07:00',
              timeZone: form.timeZone || 'Asia/Shanghai',
            },
            max_daily_proactive: maxDaily,
            sweep_interval_minutes: sweepMin,
            note: String(form.note ?? '').trim().slice(0, 1000),
          };
        }
        function SettingsSwitch({ checked, disabled, label, onChange }) {
          return h('button', {
            type: 'button',
            role: 'switch',
            className: 'pa-set-switch',
            'aria-checked': checked ? 'true' : 'false',
            'aria-label': label,
            disabled: Boolean(disabled),
            onClick: () => !disabled && onChange(!checked),
          }, h('span', { className: 'pa-set-switch-knob' }));
        }
        function SettingsSectionCard({ icon, title, right, children }) {
          return h('section', { className: 'pa-set-card' },
            h('div', { className: 'pa-set-card-head' },
              h('div', { className: 'pa-set-card-title-wrap' },
                h('span', { className: 'pa-set-card-ico' }, h(ActivitySvgIcon, { name: icon, size: 15 })),
                h('div', { className: 'pa-set-card-title' }, title)),
              right || null),
            h('div', { className: 'pa-set-body' }, children));
        }
        function PersonalAgentSettingsPage() {
          const [loading, setLoading] = useState(true);
          const [loadError, setLoadError] = useState('');
          const [proactive, setProactive] = useState(() => normalizeProactiveForm(null));
          const [proactiveBusy, setProactiveBusy] = useState(false);
          const [proactiveMsg, setProactiveMsg] = useState(null);

          const [weixin, setWeixin] = useState(null);
          const [imBusy, setImBusy] = useState(false);
          const [imMsg, setImMsg] = useState(null);
          const [confirmUnbind, setConfirmUnbind] = useState(false);
          const [pairing, setPairing] = useState(null);
          const [pinInput, setPinInput] = useState('');
          const [copiedUrl, setCopiedUrl] = useState(false);
          const pairingTimerRef = useRef(null);

          const [advancedOpen, setAdvancedOpen] = useState(false);
          const [prefs, setPrefs] = useState({ autoHandoffMs: 30000, quickResponseTimeoutMs: 8000, taskReasoningEffort: '' });
          const [prefsBusy, setPrefsBusy] = useState(false);
          const [prefsMsg, setPrefsMsg] = useState(null);

          const [dream, setDream] = useState({ last_dream_at: null, last_summary: null });
          const [dreamBusy, setDreamBusy] = useState(false);
          const [dreamMsg, setDreamMsg] = useState(null);

          const [health, setHealth] = useState(null);
          const [engines, setEngines] = useState({ items: [], connected_executors: [] });

          const loadAll = useCallback(async () => {
            setLoading(true);
            setLoadError('');
            try {
              const [proRes, chRes, prefRes, dreamRes, engRes, healthRes, profileRes] = await Promise.allSettled([
                api('/api/v1/proactive'),
                api('/api/v1/channels'),
                api('/api/v1/preferences'),
                api('/api/v1/memory/dream'),
                api('/api/v1/tasks/engines'),
                api('/health'),
                api('/api/v1/profile'),
              ]);
              if (profileRes.status === 'fulfilled' && profileRes.value?.botName) {
                syncName(profileRes.value.botName);
              }
              if (proRes.status === 'fulfilled') setProactive(normalizeProactiveForm(proRes.value));
              if (chRes.status === 'fulfilled') {
                const list = Array.isArray(chRes.value?.channels) ? chRes.value.channels : [];
                setWeixin(list.find(c => c.platform === 'weixin') ?? null);
              }
              if (prefRes.status === 'fulfilled' && prefRes.value) setPrefs(prefRes.value);
              if (dreamRes.status === 'fulfilled' && dreamRes.value) setDream(dreamRes.value);
              if (engRes.status === 'fulfilled' && engRes.value) {
                setEngines({
                  items: Array.isArray(engRes.value.items) ? engRes.value.items : [],
                  connected_executors: Array.isArray(engRes.value.connected_executors) ? engRes.value.connected_executors : [],
                });
              }
              setHealth(healthRes.status === 'fulfilled' ? healthRes.value : null);
              if ([proRes, chRes, prefRes, dreamRes, engRes, healthRes].every(r => r.status === 'rejected')) {
                setLoadError('无法连接到 Personal Agent 内核，请确认内核已启动。');
              }
            } finally {
              setLoading(false);
            }
          }, []);

          useEffect(() => {
            void loadAll();
            return () => {
              if (pairingTimerRef.current) clearTimeout(pairingTimerRef.current);
            };
          }, [loadAll]);

          const saveProactive = async (overrideForm, quietFeedback = false) => {
            const target = overrideForm ?? proactive;
            setProactiveBusy(true);
            setProactiveMsg(null);
            try {
              const res = await api('/api/v1/proactive', { dispatch_rules: buildProactivePatch(target) });
              setProactive(normalizeProactiveForm(res));
              if (!quietFeedback) setProactiveMsg({ ok: true, text: '已保存' });
            } catch (err) {
              setProactiveMsg({ ok: false, text: `保存失败：${err?.code || err?.message || '请检查参数'}` });
            } finally {
              setProactiveBusy(false);
            }
          };

          const stopPairing = () => {
            if (pairingTimerRef.current) {
              clearTimeout(pairingTimerRef.current);
              pairingTimerRef.current = null;
            }
            setPairing(null);
            setPinInput('');
          };

          const pollWeixin = async (pairingId, pin) => {
            try {
              const res = await api('/api/v1/channels/weixin/pairing/poll', {
                pairing_id: pairingId,
                ...(pin ? { pin } : {}),
              });
              if (res?.status === 'confirmed') {
                stopPairing();
                setWeixin(res.channel ?? null);
                setImMsg({ ok: true, text: '微信已绑定成功' });
                return;
              }
              if (res?.status === 'expired' || res?.status === 'blocked' || res?.status === 'already_bound') {
                stopPairing();
                setImMsg({ ok: false, text: `绑定已结束（${res.status}），请重新扫码` });
                return;
              }
              setPairing(prev => (prev && prev.pairing_id === pairingId ? { ...prev, status: res?.status || 'waiting' } : prev));
              if (res?.status !== 'pin_required') {
                pairingTimerRef.current = setTimeout(() => { void pollWeixin(pairingId); }, 1500);
              }
            } catch (err) {
              setPairing(prev => (prev && prev.pairing_id === pairingId ? { ...prev, status: 'error', error: err?.code || err?.message } : prev));
            }
          };

          const startWeixinPairing = async () => {
            stopPairing();
            setImBusy(true);
            setImMsg(null);
            setConfirmUnbind(false);
            try {
              const res = await api('/api/v1/channels/weixin/pairing/start', {});
              setPairing({ pairing_id: res.pairing_id, qr_url: res.qr_url, expires_at: res.expires_at, status: 'waiting' });
              pairingTimerRef.current = setTimeout(() => { void pollWeixin(res.pairing_id); }, 1200);
            } catch (err) {
              setImMsg({ ok: false, text: `发起绑定失败：${err?.code || err?.message || '未知错误'}` });
            } finally {
              setImBusy(false);
            }
          };

          const updateWeixinEnabled = async (nextEnabled) => {
            setImBusy(true);
            setImMsg(null);
            try {
              const res = await api(`/api/v1/channels/weixin/${nextEnabled ? 'enable' : 'disable'}`, {});
              setWeixin(res?.channel ?? weixin);
            } catch (err) {
              setImMsg({ ok: false, text: `操作失败：${err?.code || err?.message || '未知错误'}` });
            } finally {
              setImBusy(false);
            }
          };

          const updateWeixinForward = async (nextForward) => {
            setImBusy(true);
            setImMsg(null);
            try {
              const res = await api('/api/v1/channels/weixin/settings', { forward_proactive: nextForward });
              setWeixin(res?.channel ?? weixin);
            } catch (err) {
              setImMsg({ ok: false, text: `更新失败：${err?.code || err?.message || '未知错误'}` });
            } finally {
              setImBusy(false);
            }
          };

          const verifyWeixin = async () => {
            setImBusy(true);
            setImMsg(null);
            try {
              const res = await api('/api/v1/channels/weixin/verify', {});
              setWeixin(res?.channel ?? weixin);
              setImMsg({ ok: true, text: '已发起重新验证' });
            } catch (err) {
              setImMsg({ ok: false, text: `校验失败：${err?.code || err?.message || '未知错误'}` });
            } finally {
              setImBusy(false);
            }
          };

          const unbindWeixin = async () => {
            if (!confirmUnbind) {
              setConfirmUnbind(true);
              return;
            }
            setImBusy(true);
            setImMsg(null);
            setConfirmUnbind(false);
            try {
              await api('/api/v1/channels/weixin/unbind', {});
              setWeixin(null);
              stopPairing();
              setImMsg({ ok: true, text: '已解绑微信' });
            } catch (err) {
              setImMsg({ ok: false, text: `解绑失败：${err?.code || err?.message || '未知错误'}` });
            } finally {
              setImBusy(false);
            }
          };

          const updatePreferences = async (patch) => {
            setPrefsBusy(true);
            setPrefsMsg(null);
            try {
              const res = await api('/api/v1/preferences', patch);
              setPrefs(res);
              setPrefsMsg({ ok: true, text: '已保存' });
            } catch (err) {
              setPrefsMsg({ ok: false, text: `保存失败：${err?.code || err?.message || '参数无效'}` });
            } finally {
              setPrefsBusy(false);
            }
          };

          const runMemoryDream = async () => {
            setDreamBusy(true);
            setDreamMsg(null);
            try {
              const res = await api('/api/v1/memory/dream', { max_age_days: 30, dry_run: false });
              const fresh = await api('/api/v1/memory/dream').catch(() => null);
              if (fresh) setDream(fresh);
              else setDream(prev => ({ ...prev, last_dream_at: new Date().toISOString(), last_summary: res }));
              setDreamMsg({ ok: true, text: '整理完成' });
            } catch (err) {
              setDreamMsg({ ok: false, text: `整理失败：${err?.code || err?.message || '未知错误'}` });
            } finally {
              setDreamBusy(false);
            }
          };

          const handoffOptions = [
            { value: 0, label: '关闭' },
            { value: 15000, label: '15 秒' },
            { value: 30000, label: '30 秒（默认）' },
            { value: 60000, label: '1 分钟' },
            { value: 120000, label: '2 分钟' },
          ];
          if (!handoffOptions.some(o => o.value === prefs.autoHandoffMs)) {
            handoffOptions.push({ value: prefs.autoHandoffMs, label: `${Math.round(prefs.autoHandoffMs / 1000)} 秒` });
          }
          const wxBadge = channelStatusBadge(weixin);
          const hasConnectedEngine = engines.connected_executors.length > 0
            || engines.items.some(e => e.status === 'connected' || e.available === true);
          const runtimeHealthy = Boolean(health?.ready);
          const runtimeText = !runtimeHealthy
            ? '内核未连接'
            : hasConnectedEngine
              ? '内核运行中 · 后台执行器已连接'
              : '内核运行中 · 后台执行器未连接';

          return h('div', { className: 'pa-settings-page' },
            h('style', null, PA_SETTINGS_CSS),
            h('div', { className: 'pa-set-head' },
              h('h2', { className: 'pa-set-title' }, settingsLabel()),
              h('p', { className: 'pa-set-sub' }, t('settingsSubtitle', { botName }))),

            loadError && h('div', { className: 'pa-set-msg pa-set-msg-err' }, loadError),

            // 1. 微信连接
            h(SettingsSectionCard, {
              icon: 'chat-circle',
              title: '微信连接',
              right: h('span', { className: `pa-set-badge pa-set-badge-${wxBadge.tone}` },
                h('span', { className: 'pa-set-dot' }),
                wxBadge.text),
            },
              weixin
                ? [
                    h('div', { key: 'wx-enable', className: 'pa-set-row' },
                      h('div', { className: 'pa-set-label-wrap' },
                        h('span', { className: 'pa-set-label' }, '启用微信通道'),
                        h('span', { className: 'pa-set-hint' }, '在微信中收发消息并与助手对话')),
                      h('div', { className: 'pa-set-ctrl' },
                        h(SettingsSwitch, {
                          checked: Boolean(weixin.enabled),
                          disabled: imBusy,
                          label: '启用微信通道',
                          onChange: next => { void updateWeixinEnabled(next); },
                        }))),
                    h('div', { key: 'wx-forward', className: 'pa-set-row' },
                      h('div', { className: 'pa-set-label-wrap' },
                        h('span', { className: 'pa-set-label' }, '主动消息同步到微信'),
                        h('span', { className: 'pa-set-hint' }, '定时提醒与主动巡检结果同时发到微信')),
                      h('div', { className: 'pa-set-ctrl' },
                        h(SettingsSwitch, {
                          checked: Boolean(weixin.forwardProactive),
                          disabled: imBusy,
                          label: '主动消息同步到微信',
                          onChange: next => { void updateWeixinForward(next); },
                        }))),
                    weixin.lastError && h('div', { key: 'wx-err', className: 'pa-set-row' },
                      h('span', { className: 'pa-set-msg pa-set-msg-err' }, `通道提示：${weixin.lastError}`)),
                    h('div', { key: 'wx-actions', className: 'pa-set-row-col' },
                      h('div', { className: 'pa-set-row-top' },
                        h('div', { className: 'pa-set-ctrl', style: { justifyContent: 'flex-start' } },
                          h('button', {
                            type: 'button',
                            className: 'pa-set-btn',
                            disabled: imBusy,
                            onClick: () => { void startWeixinPairing(); },
                          }, h(ActivitySvgIcon, { name: 'qr-code', size: 14 }), '重新扫码'),
                          h('button', {
                            type: 'button',
                            className: 'pa-set-btn',
                            disabled: imBusy,
                            onClick: () => { void verifyWeixin(); },
                          }, h(ActivitySvgIcon, { name: 'check-circle', size: 14 }), '重新验证'),
                          h('button', {
                            type: 'button',
                            className: 'pa-set-btn pa-set-btn-danger',
                            disabled: imBusy,
                            onClick: () => { void unbindWeixin(); },
                          }, h(ActivitySvgIcon, { name: 'link-break', size: 14 }), confirmUnbind ? '再次点击确认解绑' : '解绑')),
                        imMsg && h('span', { className: `pa-set-msg ${imMsg.ok ? 'pa-set-msg-ok' : 'pa-set-msg-err'}` }, imMsg.text))),
                  ]
                : h('div', { className: 'pa-set-row' },
                    h('div', { className: 'pa-set-label-wrap' },
                      h('span', { className: 'pa-set-label' }, '绑定微信账号'),
                      h('span', { className: 'pa-set-hint' }, '绑定后可在微信中直接与助手对话并接收提醒')),
                    h('div', { className: 'pa-set-ctrl' },
                      imMsg && h('span', { className: `pa-set-msg ${imMsg.ok ? 'pa-set-msg-ok' : 'pa-set-msg-err'}` }, imMsg.text),
                      h('button', {
                        type: 'button',
                        className: 'pa-set-btn pa-set-btn-primary',
                        disabled: imBusy,
                        onClick: () => { void startWeixinPairing(); },
                      }, h(ActivitySvgIcon, { name: 'qr-code', size: 14 }), '扫码绑定'))),

              pairing && h('div', { className: 'pa-set-row-col' },
                h('div', { className: 'pa-set-pair-box' },
                  h('div', { className: 'pa-set-row-top' },
                    h('span', { className: 'pa-set-label' },
                      pairing.status === 'scanned' ? '已扫码，请在微信中确认登录…'
                        : pairing.status === 'pin_required' ? '需要输入微信验证码'
                        : pairing.status === 'error' ? `轮询异常：${pairing.error || '请重试'}`
                        : '请使用微信打开或扫描下方绑定链接'),
                    h('button', { type: 'button', className: 'pa-set-btn', onClick: stopPairing }, '取消')),
                  pairing.qr_url && /^data:image\//.test(pairing.qr_url)
                    ? h('img', { src: pairing.qr_url, alt: '微信绑定二维码', style: { width: 148, height: 148, borderRadius: 8, background: '#fff', padding: 6 } })
                    : h('p', { className: 'pa-set-pair-url' }, pairing.qr_url),
                  h('div', { className: 'pa-set-ctrl', style: { justifyContent: 'flex-start' } },
                    pairing.qr_url && h('button', {
                      type: 'button',
                      className: 'pa-set-btn',
                      onClick: () => {
                        navigator.clipboard?.writeText?.(pairing.qr_url);
                        setCopiedUrl(true);
                        setTimeout(() => setCopiedUrl(false), 1800);
                      },
                    }, h(ActivitySvgIcon, { name: 'copy', size: 13 }), copiedUrl ? '已复制链接' : '复制链接'),
                    pairing.qr_url && /^https?:\/\//.test(pairing.qr_url) && h('a', {
                      href: pairing.qr_url,
                      target: '_blank',
                      rel: 'noreferrer',
                      className: 'pa-set-btn',
                      style: { textDecoration: 'none' },
                    }, '在浏览器打开')),
                  pairing.status === 'pin_required' && h('div', { className: 'pa-set-ctrl', style: { justifyContent: 'flex-start' } },
                    h('input', {
                      type: 'text',
                      className: 'pa-set-input',
                      placeholder: '输入微信数字验证码',
                      value: pinInput,
                      onChange: e => setPinInput(e.target.value),
                    }),
                    h('button', {
                      type: 'button',
                      className: 'pa-set-btn pa-set-btn-primary',
                      disabled: !pinInput.trim(),
                      onClick: () => {
                        const code = pinInput.trim();
                        setPinInput('');
                        void pollWeixin(pairing.pairing_id, code);
                      },
                    }, '提交验证码'))))),

            // 2. 主动提醒与免打扰
            h(SettingsSectionCard, {
              icon: 'bell',
              title: '主动提醒与免打扰',
              right: proactiveMsg ? h('span', { className: `pa-set-msg ${proactiveMsg.ok ? 'pa-set-msg-ok' : 'pa-set-msg-err'}` }, proactiveMsg.text) : null,
            },
              h('div', { className: 'pa-set-row' },
                h('div', { className: 'pa-set-label-wrap' },
                  h('span', { className: 'pa-set-label' }, '允许主动提醒'),
                  h('span', { className: 'pa-set-hint' }, '关闭后将暂停普通主动提醒，高优先级告警不受影响')),
                h('div', { className: 'pa-set-ctrl' },
                  h(SettingsSwitch, {
                    checked: proactive.enabled,
                    disabled: proactiveBusy || loading,
                    label: '允许主动提醒',
                    onChange: next => {
                      const updated = { ...proactive, enabled: next };
                      setProactive(updated);
                      void saveProactive(updated);
                    },
                  }))),

              h('div', { className: 'pa-set-row-col' },
                h('div', { className: 'pa-set-row-top' },
                  h('div', { className: 'pa-set-label-wrap' },
                    h('span', { className: 'pa-set-label' }, '免打扰时段'),
                    h('span', { className: 'pa-set-hint' }, '免打扰期间普通提醒会顺延至时段结束后发送')),
                  h('div', { className: 'pa-set-ctrl' },
                    h(SettingsSwitch, {
                      checked: proactive.quietEnabled,
                      disabled: proactiveBusy || loading,
                      label: '启用免打扰时段',
                      onChange: next => {
                        const updated = { ...proactive, quietEnabled: next };
                        setProactive(updated);
                        void saveProactive(updated);
                      },
                    }))),
                proactive.quietEnabled && h('div', { className: 'pa-set-time-bar' },
                  h('input', {
                    type: 'time',
                    className: 'pa-set-input pa-set-input-time',
                    value: proactive.quietStart,
                    disabled: proactiveBusy,
                    onChange: e => setProactive(prev => ({ ...prev, quietStart: e.target.value })),
                    onBlur: e => { void saveProactive({ ...proactive, quietStart: e.target.value }); },
                  }),
                  h('span', { className: 'pa-set-hint' }, '至'),
                  h('input', {
                    type: 'time',
                    className: 'pa-set-input pa-set-input-time',
                    value: proactive.quietEnd,
                    disabled: proactiveBusy,
                    onChange: e => setProactive(prev => ({ ...prev, quietEnd: e.target.value })),
                    onBlur: e => { void saveProactive({ ...proactive, quietEnd: e.target.value }); },
                  }))),

              h('div', { className: 'pa-set-row' },
                h('div', { className: 'pa-set-label-wrap' },
                  h('span', { className: 'pa-set-label' }, '每日提醒上限'),
                  h('span', { className: 'pa-set-hint' }, '达到上限后普通提醒会顺延（0–50）')),
                h('div', { className: 'pa-set-ctrl' },
                  h('input', {
                    type: 'number',
                    min: 0,
                    max: 50,
                    className: 'pa-set-input pa-set-input-num',
                    value: proactive.maxDailyProactive,
                    disabled: proactiveBusy,
                    onChange: e => setProactive(prev => ({ ...prev, maxDailyProactive: Number(e.target.value) })),
                    onBlur: e => { void saveProactive({ ...proactive, maxDailyProactive: Number(e.target.value) }); },
                  }),
                  h('span', { className: 'pa-set-hint' }, '条 / 天'))),

              h('div', { className: 'pa-set-row-col' },
                h('div', { className: 'pa-set-label-wrap' },
                  h('span', { className: 'pa-set-label' }, '提醒偏好'),
                  h('span', { className: 'pa-set-hint' }, '用自然语言告诉助手什么时候该找你、什么时候别打扰')),
                h('textarea', {
                  className: 'pa-set-textarea',
                  maxLength: 1000,
                  placeholder: '例如：周末只报盘面异动，作息约凌晨3点睡、早上11点起',
                  value: proactive.note,
                  disabled: proactiveBusy,
                  onChange: e => setProactive(prev => ({ ...prev, note: e.target.value })),
                }),
                h('div', { style: { display: 'flex', justifyContent: 'flex-end' } },
                  h('button', {
                    type: 'button',
                    className: 'pa-set-btn pa-set-btn-primary',
                    disabled: proactiveBusy || loading,
                    onClick: () => { void saveProactive(); },
                  }, proactiveBusy ? '保存中…' : '保存偏好')))),

            // 3. 高级设置（默认折叠）
            h('section', { className: 'pa-set-card' },
              h('button', {
                type: 'button',
                className: 'pa-set-card-head pa-set-card-head-btn',
                'aria-expanded': advancedOpen ? 'true' : 'false',
                onClick: () => setAdvancedOpen(prev => !prev),
              },
                h('div', { className: 'pa-set-card-title-wrap' },
                  h('span', { className: 'pa-set-card-ico' }, h(ActivitySvgIcon, { name: 'sliders-horizontal', size: 15 })),
                  h('div', { className: 'pa-set-card-title' }, '高级设置')),
                h('span', { className: `pa-set-chevron ${advancedOpen ? 'pa-set-chevron-open' : ''}` },
                  h(ActivitySvgIcon, { name: 'caret-down', size: 15 }))),

              advancedOpen && h('div', { className: 'pa-set-body pa-set-reveal' },
                h('div', { className: 'pa-set-row' },
                  h('div', { className: 'pa-set-label-wrap' },
                    h('span', { className: 'pa-set-label' }, '长任务自动转后台'),
                    h('span', { className: 'pa-set-hint' }, '超过该时长未完成时自动转为后台任务继续执行')),
                  h('div', { className: 'pa-set-ctrl' },
                    prefsMsg && h('span', { className: `pa-set-msg ${prefsMsg.ok ? 'pa-set-msg-ok' : 'pa-set-msg-err'}` }, prefsMsg.text),
                    h('select', {
                      className: 'pa-set-select',
                      value: String(prefs.autoHandoffMs),
                      disabled: prefsBusy || loading,
                      onChange: e => { void updatePreferences({ autoHandoffMs: Number(e.target.value) }); },
                    }, handoffOptions.map(o => h('option', { key: o.value, value: String(o.value) }, o.label))))),

                h('div', { className: 'pa-set-row' },
                  h('div', { className: 'pa-set-label-wrap' },
                    h('span', { className: 'pa-set-label' }, '后台任务思考强度'),
                    h('span', { className: 'pa-set-hint' }, '仅作用于后台任务；前台聊天在输入框底部切换')),
                  h('div', { className: 'pa-set-ctrl' },
                    h('select', {
                      className: 'pa-set-select',
                      value: prefs.taskReasoningEffort || '',
                      disabled: prefsBusy || loading,
                      onChange: e => { void updatePreferences({ taskReasoningEffort: e.target.value }); },
                    },
                      h('option', { value: '' }, '自动（默认）'),
                      h('option', { value: 'off' }, '关闭'),
                      h('option', { value: 'low' }, '低'),
                      h('option', { value: 'medium' }, '中'),
                      h('option', { value: 'high' }, '高')))),

                h('div', { className: 'pa-set-row' },
                  h('div', { className: 'pa-set-label-wrap' },
                    h('span', { className: 'pa-set-label' }, '记忆整理'),
                    h('span', { className: 'pa-set-hint' }, `上次整理：${formatSettingsTimestamp(dream.last_dream_at)}`)),
                  h('div', { className: 'pa-set-ctrl' },
                    dreamMsg && h('span', { className: `pa-set-msg ${dreamMsg.ok ? 'pa-set-msg-ok' : 'pa-set-msg-err'}` }, dreamMsg.text),
                    h('button', {
                      type: 'button',
                      className: 'pa-set-btn',
                      disabled: dreamBusy || loading,
                      onClick: () => { void runMemoryDream(); },
                    }, h(ActivitySvgIcon, { name: 'arrows-clockwise', size: 13 }), dreamBusy ? '整理中…' : '立即整理'))),

                h('div', { className: 'pa-set-row' },
                  h('div', { className: 'pa-set-label-wrap' },
                    h('span', { className: 'pa-set-label' }, '运行状态'),
                    h('span', { className: 'pa-set-hint' }, runtimeText)),
                  h('span', { className: `pa-set-badge ${runtimeHealthy && hasConnectedEngine ? 'pa-set-badge-ok' : runtimeHealthy ? 'pa-set-badge-warn' : 'pa-set-badge-err'}` },
                    h('span', { className: 'pa-set-dot' }),
                    runtimeHealthy ? '正常' : '离线')))));
        }
        ctx.slots.inject('sidebar.panellist', () => {
          const register = () => ctx.slots.register({
            name: 'sidebar.panellist', id: PANEL, order: 20, locale: NS, label,
          }, BotIcon);
          let dispose = register();
          refreshSidebar = () => { dispose(); dispose = register(); };
          return () => { refreshSidebar = undefined; dispose(); };
        });
        ctx.slots.inject('settings.section', () => {
          const register = () => ctx.slots.register({
            name: 'settings.section', id: PANEL, order: 120, locale: NS, label: settingsLabel,
          }, PersonalAgentSettingsPage);
          let dispose = register();
          refreshSettingsSection = () => { dispose(); dispose = register(); };
          return () => { refreshSettingsSection = undefined; dispose(); };
        });
        ctx.slots.inject('settings.section.icon', () => ctx.slots.register({
          name: 'settings.section.icon', id: PANEL, order: 120,
        }, ({ size = 18 } = {}) => h(BotIcon, { size })));
      },
    };
  },
});
