# Provider choices

Depth Clock analyzes the visible crop on the display for all photo sources, including Drive. Only direct uploads accept an optional manual foreground. Photos stay with the existing delivery path.

| Source | Connection and behavior |
|---|---|
| Landscapes | Seven bundled examples, read-only and offline. |
| [Drive](GOOGLE_DRIVE.md) | Private Viewer service account, folder sync, authenticated downloads for JPEG, PNG and WebP, and Google previews for HEIF and HEIC. |
| [Custom](CUSTOM_PHOTO_API.md) | Owner-approved HTTPS API, cursor pages, header profiles, optional thumbnails. |
| Uploads | Browser resizes and re-encodes with orientation, strips original metadata, computes thumbnails. Worker hashes display bytes for duplicate detection. D1 holds capped images. For Lock Screen depth open an uploaded photo and add a matching transparent PNG under 950 KB. Only the foreground should be opaque. Motion is disabled for a masked Lock Screen slide to keep both layers aligned. Favorites, title and weight can be edited. |
| R2 | Optional upload destination only. No bucket scanning or public access. |
| [Google Photos](GOOGLE_PHOTOS.md), [iCloud](ICLOUD_SHARED_ALBUMS.md) | Disabled adapters. Use manual import. |

Select photos via circles and choose New album or add to an existing album. Use the filter to rename or delete a collection. In an album, Replace album selection replaces its membership. Deleting an album preserves files. Favorite remote photos are indexed locally. Resync can replace provider metadata. Reconnect to change endpoint credentials or folder settings.

**Photos → Select → Remove** deletes the selected library entries everywhere, including album memberships and foregrounds. Drive and custom provider originals stay upstream. Each removed provider item leaves only a source reference and a SHA-256 fingerprint in D1. Sync checks these exclusions in the same batch as its imports. Disconnecting a source clears its exclusions. A new connection can therefore import the same originals again. To bring back just one Drive photo, upload a copy through Studio. Deleting an upload removes its stored bytes, and the same image can be uploaded again.

Remote adapters implement list and image. Each configured source is an album, with authorization and paging internal to the adapter. A single synchronization includes a connectivity check and replacement. Failure retains the old snapshot. The refresh button on a TV retrieves the current Cloud library. Use Test & sync in Sources to pull from upstream.

## Optional R2

Review [costs](COSTS.md) and [subscription](https://developers.cloudflare.com/r2/get-started/) first. Only after choosing billing, create a private Standard bucket and add a top-level r2_buckets array with one object containing binding R2 and bucket_name set to its name. Redeploy. Studio then offers R2 in the upload dialog. There is no automatic enrollment. Delete stored R2 photos before unbinding, check for orphaned objects and disable the subscription in the dashboard to avoid future fees. Internal limits cannot cap provider billing.
