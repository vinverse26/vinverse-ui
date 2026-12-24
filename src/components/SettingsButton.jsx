import { useState } from "react";
import { useAppState } from "../platform/AppState.jsx";

export default function SettingsButton() {
  const { theme, setTheme } = useAppState();
  const [open, setOpen] = useState(false);

  return (
    <>
      <button className="btn ghost settings-btn" type="button" onClick={() => setOpen(true)}>
        Settings
      </button>
      {open ? (
        <div className="settings-backdrop" role="presentation" onClick={() => setOpen(false)}>
          <div
            className="card settings-panel"
            role="dialog"
            aria-labelledby="settings-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="ws-head">
              <h3 id="settings-title">Settings</h3>
              <button className="btn ghost" type="button" onClick={() => setOpen(false)}>
                Close
              </button>
            </div>
            <fieldset className="settings-theme">
              <legend>Appearance</legend>
              <label>
                <input
                  type="radio"
                  name="theme"
                  checked={theme === "dark"}
                  onChange={() => setTheme("dark")}
                />{" "}
                Dark
              </label>
              <label>
                <input
                  type="radio"
                  name="theme"
                  checked={theme === "light"}
                  onChange={() => setTheme("light")}
                />{" "}
                Light
              </label>
            </fieldset>
            <p className="muted-line">
              The consultant stays terse. DIY or hire, the address, and the scope stay on the project where you said them.
            </p>
          </div>
        </div>
      ) : null}
    </>
  );
}
