export default function BidderPanel({ project, onSearch, onOutreach, onUploadPhotos, onChangeContext }) {
  const result = project.biddersResult;
  const outreach = project.outreachResult;
  const providers = result?.providers || [];
  const photos = project.photos || [];

  return (
    <section className="bidders card">
      <h3>Bidders</h3>
      <p className="muted-line">
        Search asks the gateway for companies that serve this address. Nothing is contacted until you choose Contact all, 5, or 10, and that only prepares an unsent draft.
      </p>
      <label className="settings-field">
        Address on this project
        <input
          value={project.context?.address || ""}
          onChange={(event) => onChangeContext({ address: event.target.value })}
          placeholder="Street, city"
        />
      </label>
      <label className="settings-field">
        Work
        <input
          value={project.context?.service || ""}
          onChange={(event) => onChangeContext({ service: event.target.value })}
          placeholder="gutter installation"
        />
      </label>
      <button className="btn" type="button" onClick={onSearch}>
        Find local companies
      </button>
      {result ? (
        result.available === false ? (
          <p className="bidder-gap">{result.reason || "Provider search is not configured."}</p>
        ) : providers.length ? (
          <ul className="provider-list">
            {providers.map((provider) => (
              <li key={`${provider.name}-${provider.url}`}>
                <div>
                  <a href={provider.url} target="_blank" rel="noreferrer">
                    {provider.name}
                  </a>
                  <p>
                    {[provider.area, provider.phone, provider.summary].filter(Boolean).join(" · ") || provider.url}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted-line">Search returned no providers.</p>
        )
      ) : (
        <p className="muted-line">No search yet.</p>
      )}
      <div className="photo-picker">
        <p>Pictures to include</p>
        {photos.length ? (
          photos.map((photo) => (
            <figure key={photo.id} className="photo-option">
              <img src={photo.dataUrl} alt="" />
              <figcaption>{photo.name}</figcaption>
            </figure>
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
        <button className="btn" type="button" disabled={!providers.length} onClick={() => onOutreach("all")}>
          Contact all
        </button>
        <button className="btn ghost" type="button" disabled={!providers.length} onClick={() => onOutreach("5")}>
          Contact 5
        </button>
        <button className="btn ghost" type="button" disabled={!providers.length} onClick={() => onOutreach("10")}>
          Contact 10
        </button>
      </div>
      {outreach ? (
        <div className="draft-list">
          <p className="draft-banner">
            {outreach.reason || "Unsent drafts."} Sent: {outreach.sent ?? 0}.
          </p>
          {(outreach.drafts || []).map((draft, index) => (
            <article key={`${draft.provider_name}-${index}`} className="draft-card">
              <p>
                <strong>To:</strong> {draft.provider_name || "Provider"} · {draft.status || "held"}
              </p>
              <p>
                <strong>Addressed:</strong> {draft.to}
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
