# INVENTORY – Buttons / Interactions

The following table lists every JSX element that defines an `onClick` (or similar tap) handler inside the codebase.  For each entry we indicate the file, line number (as reported by `grep`), and a short description of the intended action.

| File | Line | Element / Context | Action description |
|------|------|-------------------|--------------------|
| `src/modules/stories/StoryViewer.tsx` | 319 | `<div … onClick={(e) => { … }}>` | Stops propagation and closes the story viewer when background is tapped. |
| `src/modules/stories/StoryViewer.tsx` | 343 | `<div … onClick={(e) => { … }}>` | Handles tap on the image area – toggles UI overlay visibility. |
| `src/modules/stories/StoryViewer.tsx` | 356 | `<div … onClick={(e) => { … }}>` | Pauses/plays video playback on tap. |
| `src/modules/stories/StoryViewer.tsx` | 368 | `<div … onClick={(e) => { … }}>` | Opens the user profile when their avatar is tapped. |
| `src/modules/stories/StoryViewer.tsx` | 432 | `<button … onClick={(e) => { … }}>` | Triggers the **like** action for the story. |
| `src/modules/stories/StoryViewer.tsx` | 440 | `<button … onClick={(e) => { … }}>` | Sends a reply/comment to the story. |
| `src/modules/stories/StoryViewer.tsx` | 450 | `<div className="…" onClick={(e) => e.stopPropagation()}>` | Prevents click‑through on the bottom toolbar. |
| `src/modules/stories/StoryViewer.tsx` | 468 | `<button … onClick={handleToggleLike}>` | Toggles like state (same as line 432, more explicit). |
| `src/modules/stories/StoryViewer.tsx` | 474 | `<button … onClick={handleSendReply}>` | Submits a text reply. |
| `src/modules/stories/StoryViewer.tsx` | 481 | `<div className="…" onClick={(e) => e.stopPropagation()}>` | Stops propagation for the comment input area. |
| `src/modules/stories/StoryViewer.tsx` | 488 | `<button … onClick={() => onAdClick && onAdClick(currentUser.campaign)}>` | Opens an advertisement link associated with the story. |
| `src/modules/stories/StoryBar.tsx` | 59 | `<div … onClick={onPress}>` | Opens the selected story. |
| `src/modules/stories/StoryBar.tsx` | 78 | `<div … onClick={(e) => { … }}>` | Handles long‑press gesture for story actions. |
| `src/modules/stories/StoryBar.tsx` | 91 | `<div … onClick={onProfilePress}>` | Navigates to the profile of the story owner. |
| `src/modules/feed/MediaCreationView.tsx` | 424 | `<button onClick={onClose}>` | Closes the media creation modal. |
| `src/modules/feed/MediaCreationView.tsx` | 443 | `<button onClick={handleNativeCamera}>` | Opens the native camera to capture a photo/video. |
| `src/modules/feed/MediaCreationView.tsx` | 450 | `<button onClick={() => fileInputRef.current?.click()}>` | Triggers the hidden file‑input for gallery upload. |
| `src/modules/feed/MediaCreationView.tsx` | 478 | `<button onClick={() => { … }}>` | Toggles flash mode for the camera. |
| `src/modules/feed/MediaCreationView.tsx` | 487 | `<button onClick={onClose}>` | Closes the preview screen. |
| `src/modules/feed/MediaCreationView.tsx` | 501 | `<button onClick={() => fileInputRef.current?.click()}>` | Opens file selector for additional media. |
| `src/modules/feed/MediaCreationView.tsx` | 520 | `<button onClick={onClose}>` | Closes the publish step. |
| `src/modules/feed/MediaCreationView.tsx` | 524 | `<button onClick={toggleFlash}>` | Switches torch/flash on/off. |
| `src/modules/feed/MediaCreationView.tsx` | 536 | `<button onClick={() => { … }}>` | Opens the location selector UI. |
| `src/modules/feed/MediaCreationView.tsx` | 547 | `<button onClick={capturePhoto}>` | Captures a photo from the video stream. |
| `src/modules/feed/MediaCreationView.tsx` | 555 | `<button onClick={toggleCamera}>` | Switches front / back camera. |
| `src/modules/feed/MediaCreationView.tsx` | 595 | `<button onClick={() => { setCapturedMedia(null); setStep('CAMERA'); … }}>` | Resets the creation flow (cancel / back). |
| `src/modules/feed/MediaCreationView.tsx` | 653 | `<button onClick={() => { … }}>` | Opens a confirmation dialog before publishing. |
| `src/modules/feed/MediaCreationView.tsx` | 689 | `<button onClick={() => setPublishError(null)}>` | Dismisses the publish‑error toast. |
| `src/modules/feed/MediaCreationView.tsx` | 695 | `<button onClick={() => { setCapturedMedia(null); setStep('CAMERA'); … }}>` | Cancels publishing and returns to camera step. |
| `src/modules/feed/MediaCreationView.tsx` | 701 | `<button onClick={mode === 'STORY' ? handlePublish : () => setStep('PUBLISH')}>` | Triggers publish for story or moves to publish step for post. |
| `src/modules/feed/MediaCreationView.tsx` | 718 | `<button onClick={() => setStep('PREVIEW')}>` | Returns to the preview screen from publish step. |
| `src/modules/feed/MediaCreationView.tsx` | 750 | `<button onClick={handleGetLocation}>` | Requests device geolocation for the post. |
| `src/modules/feed/MediaCreationView.tsx` | 766 | `<button onClick={() => { … }}>` | Opens location search dropdown. |
| `src/modules/feed/MediaCreationView.tsx` | 788 | `<button onClick={() => setPublishError(null)}>` | Clears publish error. |
| `src/modules/feed/MediaCreationView.tsx` | 792 | `<button onClick={handlePublish}>` | Initiates the upload of media and creates the database record. |

> **Nota:** esta lista cobre todos os `onClick` encontrados com `grep`. Outros tipos de interação (ex.: `onPress`, `onIonChange`, `onSwipe`) podem existir e serão incluídos nas próximas análises.
