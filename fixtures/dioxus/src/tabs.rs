use dioxus::prelude::*;
use wasm_bindgen::JsCast;

fn focus_tab(idx: usize) {
    let id = match idx {
        0 => "tab-1",
        1 => "tab-2",
        _ => "tab-3",
    };
    if let Some(window) = web_sys::window() {
        if let Some(doc) = window.document() {
            if let Some(el) = doc.get_element_by_id(id) {
                if let Ok(html_el) = el.dyn_into::<web_sys::HtmlElement>() {
                    let _ = html_el.focus();
                }
            }
        }
    }
}

#[component]
pub fn TabsComponent() -> Element {
    let mut active_tab = use_signal(|| 0usize);

    use_effect(move || {
        if let Some(window) = web_sys::window() {
            if let Some(doc) = window.document() {
                if let Some(root) = doc.get_element_by_id("conformance-root") {
                    let _ = root.set_attribute("data-conformance-ready", "true");
                }
            }
        }
    });

    let on_keydown = move |ev: KeyboardEvent| {
        let key = ev.key();
        let current = active_tab();
        let tab_count = 3;

        let next_index = match key {
            Key::ArrowRight => (current + 1) % tab_count,
            Key::ArrowLeft => (current + tab_count - 1) % tab_count,
            Key::Home => 0,
            Key::End => tab_count - 1,
            _ => return,
        };

        ev.prevent_default();
        active_tab.set(next_index);
        focus_tab(next_index);
    };

    let tab_idx = active_tab();

    rsx! {
        div {
            class: "tabs-container",
            h1 {
                style: "font-size: 1.25rem; margin-top: 0;",
                "Compliant W3C APG Tabs (Dioxus 0.6)"
            }
            div {
                role: "tablist",
                aria_label: "Configuration Settings",
                "data-conformance-role": "tablist",
                onkeydown: on_keydown,
                button {
                    r#type: "button",
                    role: "tab",
                    id: "tab-1",
                    aria_selected: if tab_idx == 0 { "true" } else { "false" },
                    aria_controls: "panel-1",
                    tabindex: if tab_idx == 0 { "0" } else { "-1" },
                    "data-conformance-role": "tab",
                    "data-conformance-id": "tab-1",
                    onclick: move |_| {
                        active_tab.set(0);
                        focus_tab(0);
                    },
                    "General"
                }
                button {
                    r#type: "button",
                    role: "tab",
                    id: "tab-2",
                    aria_selected: if tab_idx == 1 { "true" } else { "false" },
                    aria_controls: "panel-2",
                    tabindex: if tab_idx == 1 { "0" } else { "-1" },
                    "data-conformance-role": "tab",
                    "data-conformance-id": "tab-2",
                    onclick: move |_| {
                        active_tab.set(1);
                        focus_tab(1);
                    },
                    "Security"
                }
                button {
                    r#type: "button",
                    role: "tab",
                    id: "tab-3",
                    aria_selected: if tab_idx == 2 { "true" } else { "false" },
                    aria_controls: "panel-3",
                    tabindex: if tab_idx == 2 { "0" } else { "-1" },
                    "data-conformance-role": "tab",
                    "data-conformance-id": "tab-3",
                    onclick: move |_| {
                        active_tab.set(2);
                        focus_tab(2);
                    },
                    "Advanced"
                }
            }
            div {
                role: "tabpanel",
                id: "panel-1",
                aria_labelledby: "tab-1",
                tabindex: "0",
                "data-conformance-role": "tabpanel",
                "data-conformance-id": "panel-1",
                hidden: tab_idx != 0,
                style: if tab_idx == 0 { "display: block;" } else { "display: none;" },
                p { "General configuration options including project name, environment, and regional defaults." }
            }
            div {
                role: "tabpanel",
                id: "panel-2",
                aria_labelledby: "tab-2",
                tabindex: "0",
                "data-conformance-role": "tabpanel",
                "data-conformance-id": "panel-2",
                hidden: tab_idx != 1,
                style: if tab_idx == 1 { "display: block;" } else { "display: none;" },
                p { "Security policies, access keys, authentication mechanisms, and session lifespans." }
            }
            div {
                role: "tabpanel",
                id: "panel-3",
                aria_labelledby: "tab-3",
                tabindex: "0",
                "data-conformance-role": "tabpanel",
                "data-conformance-id": "panel-3",
                hidden: tab_idx != 2,
                style: if tab_idx == 2 { "display: block;" } else { "display: none;" },
                p { "Advanced diagnostic settings, telemetry collection switches, and debugging hooks." }
            }
        }
    }
}
