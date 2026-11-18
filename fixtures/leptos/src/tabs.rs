use leptos::prelude::*;
use wasm_bindgen::JsCast;

fn focus_tab(idx: usize) {
    let id = match idx {
        0 => "tab-1",
        1 => "tab-2",
        _ => "tab-3",
    };
    if let Some(doc) = web_sys::window().and_then(|w| w.document()) {
        if let Some(el) = doc.get_element_by_id(id) {
            if let Ok(html_el) = el.dyn_into::<web_sys::HtmlElement>() {
                let _ = html_el.focus();
            }
        }
    }
}

#[component]
pub fn TabsComponent() -> impl IntoView {
    let active_tab = RwSignal::new(0usize);

    Effect::new(move |_| {
        if let Some(root) = document().get_element_by_id("conformance-root") {
            let _ = root.set_attribute("data-conformance-ready", "true");
        }
    });

    let on_keydown = move |ev: web_sys::KeyboardEvent| {
        let key = ev.key();
        let current = active_tab.get();
        let tab_count = 3;

        let next_index = match key.as_str() {
            "ArrowRight" => (current + 1) % tab_count,
            "ArrowLeft" => (current + tab_count - 1) % tab_count,
            "Home" => 0,
            "End" => tab_count - 1,
            _ => return,
        };

        ev.prevent_default();
        active_tab.set(next_index);
        focus_tab(next_index);
    };

    view! {
        <div class="tabs-container">
            <h1 style="font-size: 1.25rem; margin-top: 0;">"Compliant W3C APG Tabs (Leptos 0.7)"</h1>
            <div
                role="tablist"
                aria-label="Configuration Settings"
                data-conformance-role="tablist"
                on:keydown=on_keydown
            >
                <button
                    type="button"
                    role="tab"
                    id="tab-1"
                    aria-selected=move || if active_tab.get() == 0 { "true" } else { "false" }
                    aria-controls="panel-1"
                    tabindex=move || if active_tab.get() == 0 { "0" } else { "-1" }
                    data-conformance-role="tab"
                    data-conformance-id="tab-1"
                    on:click=move |_| {
                        active_tab.set(0);
                        focus_tab(0);
                    }
                >
                    "General"
                </button>
                <button
                    type="button"
                    role="tab"
                    id="tab-2"
                    aria-selected=move || if active_tab.get() == 1 { "true" } else { "false" }
                    aria-controls="panel-2"
                    tabindex=move || if active_tab.get() == 1 { "0" } else { "-1" }
                    data-conformance-role="tab"
                    data-conformance-id="tab-2"
                    on:click=move |_| {
                        active_tab.set(1);
                        focus_tab(1);
                    }
                >
                    "Security"
                </button>
                <button
                    type="button"
                    role="tab"
                    id="tab-3"
                    aria-selected=move || if active_tab.get() == 2 { "true" } else { "false" }
                    aria-controls="panel-3"
                    tabindex=move || if active_tab.get() == 2 { "0" } else { "-1" }
                    data-conformance-role="tab"
                    data-conformance-id="tab-3"
                    on:click=move |_| {
                        active_tab.set(2);
                        focus_tab(2);
                    }
                >
                    "Advanced"
                </button>
            </div>

            <div
                role="tabpanel"
                id="panel-1"
                aria-labelledby="tab-1"
                tabindex="0"
                data-conformance-role="tabpanel"
                data-conformance-id="panel-1"
                hidden=move || active_tab.get() != 0
                style:display=move || if active_tab.get() == 0 { "block" } else { "none" }
            >
                <p>"General configuration options including project name, environment, and regional defaults."</p>
            </div>

            <div
                role="tabpanel"
                id="panel-2"
                aria-labelledby="tab-2"
                tabindex="0"
                data-conformance-role="tabpanel"
                data-conformance-id="panel-2"
                hidden=move || active_tab.get() != 1
                style:display=move || if active_tab.get() == 1 { "block" } else { "none" }
            >
                <p>"Security policies, access keys, authentication mechanisms, and session lifespans."</p>
            </div>

            <div
                role="tabpanel"
                id="panel-3"
                aria-labelledby="tab-3"
                tabindex="0"
                data-conformance-role="tabpanel"
                data-conformance-id="panel-3"
                hidden=move || active_tab.get() != 2
                style:display=move || if active_tab.get() == 2 { "block" } else { "none" }
            >
                <p>"Advanced diagnostic settings, telemetry collection switches, and debugging hooks."</p>
            </div>
        </div>
    }
}
