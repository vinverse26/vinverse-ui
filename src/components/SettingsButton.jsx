import { useState } from "react";
import { useAppState } from "../platform/AppState.jsx";

export default function SettingsButton() {
  const { theme, setTheme, preferences, updatePreferences } = useAppState();
  const [open, setOpen] = useState(false);

  function onField(key, value) {
    updatePreferences({ [key]: value });
  }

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
            <p className="muted-line">The Master Consultant stays terse and keeps these preferences.</p>
            <label className="settings-field">
              Approach
              <input
                value={preferences.approach}
                onChange={(event) => onField("approach", event.target.value)}
                placeholder="DIY or Hire"
              />
            </label>
            <label className="settings-field">
              Address
              <input
                value={preferences.address}
                onChange={(event) => onField("address", event.target.value)}
                placeholder="Street, city"
              />
            </label>
            <label className="settings-field">
              Scope
              <input
                value={preferences.scope}
                onChange={(event) => onField("scope", event.target.value)}
                placeholder="What the work includes"
              />
            </label>
          </div>
        </div>
      ) : null}
    </>
  );
}
