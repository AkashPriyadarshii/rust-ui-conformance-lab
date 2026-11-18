use wasm_bindgen::JsCast;
use web_sys::KeyboardEvent;
use yew::prelude::*;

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

#[function_component(TabsComponent)]
pub fn tabs_component() -> Html {
    let active_tab = use_state(|| 0usize);

    {
        use_effect_with((), move |_| {
            if let Some(window) = web_sys::window() {
                if let Some(doc) = window.document() {
                    if let Some(root) = doc.get_element_by_id("conformance-root") {
                        let _ = root.set_attribute("data-conformance-ready", "true");
                    }
                }
            }
            || ()
        });
    }

    let on_keydown = {
        let active_tab = active_tab.clone();
        Callback::from(move |ev: KeyboardEvent| {
            let key = ev.key();
            let current = *active_tab;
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
        })
    };

    let select_tab_0 = {
        let active_tab = active_tab.clone();
        Callback::from(move |_| {
            active_tab.set(0);
            focus_tab(0);
        })
    };

    let select_tab_1 = {
        let active_tab = active_tab.clone();
        Callback::from(move |_| {
            active_tab.set(1);
            focus_tab(1);
        })
    };

    let select_tab_2 = {
        let active_tab = active_tab.clone();
        Callback::from(move |_| {
            active_tab.set(2);
            focus_tab(2);
        })
    };

    let tab_idx = *active_tab;

    html! {
        <div class="tabs-container">
            <h1 style="font-size: 1.25rem; margin-top: 0;">{"Compliant W3C APG Tabs (Yew 0.21)"}</h1>
            <div
                role="tablist"
                aria-label="Configuration Settings"
                data-conformance-role="tablist"
                onkeydown={on_keydown}
            >
                <button
                    type="button"
                    role="tab"
                    id="tab-1"
                    aria-selected={if tab_idx == 0 { "true" } else { "false" }}
                    aria-controls="panel-1"
                    tabindex={if tab_idx == 0 { "0" } else { "-1" }}
                    data-conformance-role="tab"
                    data-conformance-id="tab-1"
                    onclick={select_tab_0}
                >
                    {"General"}
                </button>
                <button
                    type="button"
                    role="tab"
                    id="tab-2"
                    aria-selected={if tab_idx == 1 { "true" } else { "false" }}
                    aria-controls="panel-2"
                    tabindex={if tab_idx == 1 { "0" } else { "-1" }}
                    data-conformance-role="tab"
                    data-conformance-id="tab-2"
                    onclick={select_tab_1}
                >
                    {"Security"}
                </button>
                <button
                    type="button"
                    role="tab"
                    id="tab-3"
                    aria-selected={if tab_idx == 2 { "true" } else { "false" }}
                    aria-controls="panel-3"
                    tabindex={if tab_idx == 2 { "0" } else { "-1" }}
                    data-conformance-role="tab"
                    data-conformance-id="tab-3"
                    onclick={select_tab_2}
                >
                    {"Advanced"}
                </button>
            </div>

            <div
                role="tabpanel"
                id="panel-1"
                aria-labelledby="tab-1"
                tabindex="0"
                data-conformance-role="tabpanel"
                data-conformance-id="panel-1"
                hidden={tab_idx != 0}
                style={if tab_idx == 0 { "display: block;" } else { "display: none;" }}
            >
                <p>{"General configuration options including project name, environment, and regional defaults."}</p>
            </div>

            <div
                role="tabpanel"
                id="panel-2"
                aria-labelledby="tab-2"
                tabindex="0"
                data-conformance-role="tabpanel"
                data-conformance-id="panel-2"
                hidden={tab_idx != 1}
                style={if tab_idx == 1 { "display: block;" } else { "display: none;" }}
            >
                <p>{"Security policies, access keys, authentication mechanisms, and session lifespans."}</p>
            </div>

            <div
                role="tabpanel"
                id="panel-3"
                aria-labelledby="tab-3"
                tabindex="0"
                data-conformance-role="tabpanel"
                data-conformance-id="panel-3"
                hidden={tab_idx != 2}
                style={if tab_idx == 2 { "display: block;" } else { "display: none;" }}
            >
                <p>{"Advanced diagnostic settings, telemetry collection switches, and debugging hooks."}</p>
            </div>
        </div>
    }
}
