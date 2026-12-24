import { useMemo, useState } from "react";
import { buildOutreachDrafts, findProviders } from "./outreach.js";

export default function BidderPanel({ project, onChangeContext, onUploadPhotos, onSaveOutreach }) {
  const [trade, setTrade] = useState("");
  const [found, setFound] = useState(null);
  const [selectedPhotos, setSelectedPhotos] = useState([]);
  const photos = project.photos || [];
  const outreach = project.outreach;

  const preview = useMemo(
    () =>
      findProviders({
        address: project.context?.address || "",
        scope: project.context?.scope || project.objective || "",
        title: project.title,
        trade,
      }),
    [project, trade]
  );

  function onFind(event) {
    event.preventDefault();
    setFound(preview);
  }

  function togglePhoto(id) {
    setSelectedPhotos((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
    );
  }

  function confirm(count) {
    if (!found) return;
    const names = photos.filter((photo) => selectedPhotos.includes(photo.id)).map((photo) => photo.name);
    const drafts = buildOutreachDrafts({
      project,
      providers: found.providers,
      count,
      photoNames: names,
    });
    onSaveOutreach({
      status: "unsent-draft",
      count,
      createdAt: new Date().toISOString(),
      drafts,
      note: "Dry run. No email was sent.",
    });
  }

  const providers = found?.providers || [];
  const contactable = providers.filter((provider) => provider.contactable).length;

  return (
    <section className="bidders card">
      <h3>Bidders</h3>
      <p className="muted-line">
        Find providers for this area, then confirm before anyone is contacted. Confirming writes an unsent draft only.
      </p>
      <div className="settings-field">
        <label>
          Address used for the search
          <input
            value={project.context?.address || ""}
            onChange={(event) => onChangeContext({ address: event.target.value })}
            placeholder="Street, city"
          />
        </label>
      </div>
      <form className="subproject-create" onSubmit={onFind}>
        <input
          value={trade}
          onChange={(event) => setTrade(event.target.value)}
          placeholder={preview.trade ? `Trade (${preview.trade})` : "Trade, such as plumber"}
          aria-label="Trade"
        />
        <button className="btn" type="submit">
          Find providers
        </button>
      </form>
      {found ? (
        <ul className="provider-list">
          {providers.map((provider) => (
            <li key={provider.id}>
              <div>
                <a href={provider.url} target="_blank" rel="noreferrer">
                  {provider.name}
                </a>
                <p>{provider.detail}</p>
              </div>
              <span className="chip">{provider.contactable ? "Can draft" : "Directory"}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted-line">No search yet. Providers are not contacted by opening this page.</p>
      )}
      <div className="photo-picker">
        <p>Pictures to include</p>
        {photos.length ? (
          photos.map((photo) => (
            <label key={photo.id} className="photo-option">
              <input
                type="checkbox"
                checked={selectedPhotos.includes(photo.id)}
                onChange={() => togglePhoto(photo.id)}
              />
              <img src={photo.dataUrl} alt="" />
              <span>{photo.name}</span>
            </label>
          ))
        ) : (
          <p className="muted-line">No project pictures yet.</p>
        )}
        <label className="btn ghost photo-upload">
          Add pictures
          <input
            type="file"
            accept="image/*"
            multiple
            onChange={(event) => {
              onUploadPhotos(event.target.files);
              event.target.value = "";
            }}
          />
        </label>
      </div>
      <div className="chip-row">
        <button className="btn" type="button" disabled={!contactable} onClick={() => confirm("all")}>
          Contact all
        </button>
        <button className="btn ghost" type="button" disabled={!contactable} onClick={() => confirm(5)}>
          Contact 5
        </button>
        <button className="btn ghost" type="button" disabled={!contactable} onClick={() => confirm(10)}>
          Contact 10
        </button>
      </div>
      {found && !contactable ? (
        <p className="muted-line">Directories are listed for the area. No contactable provider matched this trade.</p>
      ) : null}
      {outreach?.drafts?.length ? (
        <div className="draft-list">
          <p className="draft-banner">Unsent drafts. Nothing was emailed.</p>
          {outreach.drafts.map((draft) => (
            <article key={draft.id} className="draft-card">
              <p>
                <strong>To:</strong> {draft.toName} · {draft.status}
              </p>
              <p>
                <strong>Subject:</strong> {draft.subject}
              </p>
              <pre>{draft.body}</pre>
            </article>
          ))}
        </div>
      ) : null}
    </section>
  );
}
