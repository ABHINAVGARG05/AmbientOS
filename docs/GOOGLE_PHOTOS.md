# Google Photos

The [March 2025 changes](https://developers.google.com/photos/support/updates) limit Library API access to app-created media. The [Ambient API](https://developers.google.com/photos/ambient/guides/about) covers frames and TVs with end-user authorization. [Partner acceptance](https://developers.google.com/photos/partner-program/overview) is required first. AmbientOS has no such approval. The capability table disables listing and sync.

[Picker](https://developers.google.com/photos/picker/guides/media-items) uses photospicker.mediaitems.readonly for an interactive selection. Its media URLs expire. A Picker session does not grant recurring album access. No verified permission to use Picker for perpetual frame storage was established, so this build does not ingest Google Photos API media. Review [Photos API policy](https://developers.google.com/photos/support/api-policy), approved scopes, deletion obligations and retention terms before adding a partner adapter. Never substitute a Drive service account or scrape private pages.

For personal originals you can download selected files yourself and use Studio Upload or a shared Drive folder. No Google Photos account data or credentials enter this app.
