use leptos::html::{Button, Div, Input, Main};
use leptos::prelude::*;

#[component]
pub fn ModalDialog() -> impl IntoView {
    let is_open = RwSignal::new(false);

    let trigger_ref = NodeRef::<Button>::new();
    let dialog_ref = NodeRef::<Div>::new();
    let backdrop_ref = NodeRef::<Div>::new();
    let first_field_ref = NodeRef::<Input>::new();
    let close_ref = NodeRef::<Button>::new();
    let background_ref = NodeRef::<Main>::new();

    // Handshake flag on #conformance-root
    Effect::new(move |_| {
        if let Some(root) = document().get_element_by_id("conformance-root") {
            let _ = root.set_attribute("data-conformance-ready", "true");
        }
    });

    let close_dialog = move || {
        is_open.set(false);
        request_animation_frame(move || {
            if let Some(trigger) = trigger_ref.get() {
                let _ = trigger.focus();
            }
        });
    };

    let open_dialog = move |_| {
        is_open.set(true);
        request_animation_frame(move || {
            if let Some(first_field) = first_field_ref.get() {
                let _ = first_field.focus();
            }
        });
    };

    // Inert background handling: sets/removes inert and aria-hidden on background-content
    Effect::new(move |_| {
        if let Some(bg) = background_ref.get() {
            let el: &web_sys::Element = bg.as_ref();
            if is_open.get() {
                let _ = el.set_attribute("inert", "");
                let _ = el.set_attribute("aria-hidden", "true");
            } else {
                let _ = el.remove_attribute("inert");
                let _ = el.remove_attribute("aria-hidden");
            }
        }
    });

    // Keyboard trap for Tab / Shift+Tab and Escape
    let on_keydown = move |ev: web_sys::KeyboardEvent| {
        if !is_open.get() {
            return;
        }

        let key = ev.key();
        if key == "Escape" {
            ev.prevent_default();
            close_dialog();
            return;
        }

        if key == "Tab" {
            let first = first_field_ref.get();
            let last = close_ref.get();

            if let (Some(first_el), Some(last_el)) = (first, last) {
                let doc = document();
                if let Some(active) = doc.active_element() {
                    let first_node: &web_sys::Node = first_el.as_ref();
                    let last_node: &web_sys::Node = last_el.as_ref();
                    let active_node: &web_sys::Node = active.as_ref();

                    if ev.shift_key() {
                        if first_node == active_node {
                            ev.prevent_default();
                            let _ = last_el.focus();
                        }
                    } else if last_node == active_node {
                        ev.prevent_default();
                        let _ = first_el.focus();
                    }
                }
            }
        }
    };

    view! {
        <div>
            <main
                node_ref=background_ref
                id="background-content"
            >
                <h1>"Compliant W3C APG Modal Dialog (Leptos 0.7)"</h1>
                <p>"Demonstrating focus trapping, inert background, and focus restoration."</p>
                <button
                    node_ref=trigger_ref
                    type="button"
                    class="btn"
                    data-conformance-role="trigger"
                    id="dialog-trigger"
                    aria-haspopup="dialog"
                    on:click=open_dialog
                >
                    "Open Dialog"
                </button>
                " "
                <button
                    type="button"
                    class="btn"
                    id="background-sibling-btn"
                >
                    "Background Sibling Action"
                </button>
            </main>

            <div
                node_ref=backdrop_ref
                data-conformance-role="backdrop"
                style:display=move || if is_open.get() { "block" } else { "none" }
                on:click=move |_| close_dialog()
            />

            <div
                node_ref=dialog_ref
                data-conformance-role="dialog"
                role="dialog"
                aria-modal="true"
                aria-labelledby="leptos-dialog-title"
                tabindex="-1"
                style:display=move || if is_open.get() { "block" } else { "none" }
                on:keydown=on_keydown
            >
                <h2 id="leptos-dialog-title" style="margin-top: 0;">"User Profile Details"</h2>
                <div class="form-group">
                    <label for="username-field">"Username"</label>
                    <input
                        node_ref=first_field_ref
                        type="text"
                        id="username-field"
                        data-conformance-role="first-field"
                        autocomplete="off"
                    />
                </div>
                <div>
                    <button
                        node_ref=close_ref
                        type="button"
                        class="btn"
                        data-conformance-role="close"
                        id="dialog-close-btn"
                        on:click=move |_| close_dialog()
                    >
                        "Close"
                    </button>
                </div>
            </div>
        </div>
    }
}
