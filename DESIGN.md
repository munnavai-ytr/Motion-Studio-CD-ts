MOTION STUDIO

Complete Product Design & UX Specification

Document type: Product Design Blueprint
Product: AI Motion Graphics Video Generator
Target platform: Mobile-first Responsive Web Application (PWA-ready)
Primary audience: Beginners, creators, social media marketers and video editors
Interface language: English, Bengali-ready (Unicode)
Design standard: Premium consumer software — Linear × Apple × CapCut
Status: First-release design specification

---

1. DESIGN PRINCIPLES

The entire product must follow these seven principles.

1.1 Creation before configuration

The main purpose is creating videos. Users should reach the video composer quickly without navigating complicated menus.

1.2 Skill-first generation

A Skill is mandatory. Every video must be generated using a selected Skill. The interface must never silently generate a video without one.

1.3 Beginner-friendly, professional underneath

The interface should look simple, while the underlying capabilities remain powerful. Advanced controls should be available without overwhelming beginners.

1.4 Mobile-first, not desktop-shrunk

Design for a 360px Android screen first. Desktop is an expanded version of the same experience, not a separate product.

1.5 User ownership

Users own their API keys, projects, uploaded files, personal Skills and generated videos. Explain clearly where data is stored and processed.

1.6 Honest system feedback

Never show fake progress, fake installation status, misleading API health, or pretend that an upload has finished.

1.7 Every screen has one primary action

Each screen must have one visually dominant action. Secondary actions must remain visually quieter.

---

2. INFORMATION ARCHITECTURE AND NAVIGATION MAP

2.1 Product naming

Working name: Motion Studio

Recommended name: Frameflow

Reason:

- Short and memorable.
- Connects naturally with video frames and creative workflows.
- Feels suitable for a commercial creator product.
- Can support future creative tools beyond motion graphics.

Use Frameflow as the design-system working name, but retain Motion Studio as the internal project name until trademark and domain availability are checked.

2.2 Main navigation

There are exactly three primary destinations.

Destination| Purpose
Home| Discover and use published templates
+ New Project| Create a video
Profile| Manage projects, Skills, saved templates and settings

Mobile navigation

Fixed bottom navigation:

- Height: 68px + device safe-area inset.
- Background: solid theme surface.
- Top border: 1px.
- Home: house icon + label.
- New Project: prominent 48px circular/rounded-square plus action.
- Profile: user-circle icon + label.

The New Project action must be visually dominant without using a different decorative color palette.

Desktop and tablet navigation

Left navigation rail:

- Width: 76px collapsed rail.
- Width: 224px when expanded.
- Position: fixed.
- Same three destinations.
- Active destination indicated by a subtle background and accent indicator.

Global top bar

Height: 60px mobile, 64px desktop.

Left:

- Current page title or product logo.

Right:

- Profile avatar, 36px.
- Opens Profile or a compact quick menu.

The quick menu contains:

- My Profile
- Settings
- Help and support
- Sign out

No additional primary navigation items.

2.3 Secondary navigation

Secondary pages must live inside the three main destinations.

Home

- Template feed
- Search
- Categories
- Trending / New
- Saved templates access through Profile

New Project

- Composer
- Skill selector
- Generation
- Project result

Profile

- My Projects
- My Skills
- Official Skills
- Saved Templates
- Usage
- Settings
- About / Legal

Admin

- Separate protected "/admin" route.
- Accessible only to authorized administrators.
- Never appears in normal user navigation.

---

3. DESIGN SYSTEM

3.1 Primary visual direction: Quiet Graphite

Use a premium editorial design language.

Visual characteristics:

- Graphite surfaces.
- Warm off-white backgrounds.
- Thin, restrained borders.
- Strong typography.
- Generous spacing.
- Small amounts of accent color.
- Large, beautiful video previews.
- No unnecessary gradients.

The product should feel like a professional creative tool rather than a generic AI chatbot.

Alternative direction

Warm Editorial: softer ivory backgrounds, charcoal typography and muted olive accents. More approachable and lifestyle-oriented, but less suitable for a professional creator tool.

3.2 Color tokens

Exactly six named color families. The accent is the only signal color.

Token| Dark theme| Light theme| Purpose
Canvas| #111412| #F7F8F5| Main background
Surface| #191D1A| #FFFFFF| Panels and cards
Raised| #222824| #F0F2ED| Elevated surfaces
Primary Text| #F2F4EF| #202520| Main text
Secondary Text| #A0A99F| #687168| Secondary text
Accent| #B8E36B| #567B20| Primary actions and active state

Additional rules:

- Accent must never become a large decorative background.
- Avoid using accent for ordinary metadata.
- Error, warning and success feedback may use semantic status colors, but these must not become additional brand accents.
- Borders use a low-opacity version of the text color.
- Never use purple-blue gradients.

3.3 Typography

English font

Primary: Inter.

Fallback: system sans-serif.

Bengali font

Primary: Noto Sans Bengali.

Fallback: system Bengali-compatible sans-serif.

Recommended pairing:

- English: Inter.
- Bengali: Noto Sans Bengali.

Use Unicode throughout the application. Never convert Bengali text into images or legacy encodings.

Type scale

Role| Size| Line height| Weight
Display| 32px| 40px| 650
Page heading| 26px| 34px| 650
Section heading| 19px| 27px| 600
Card heading| 16px| 24px| 600
Body| 14px| 23px| 400
Small body| 13px| 21px| 400
Caption| 12px| 19px| 400
Button| 14px| 20px| 600
Metadata| 11px| 17px| 500

Bengali-specific rules:

- Body text: minimum 14px.
- Bengali headings: minimum 18px.
- Bengali line-height: 1.55–1.7.
- Never force English-style tight line heights onto Bengali.
- Do not clip vowel signs or upper/lower script marks.
- Allow text containers to grow naturally.

3.4 Spacing system

Use a 4px base unit.

Token| Value
XS| 4px
SM| 8px
MD| 12px
LG| 16px
XL| 20px
2XL| 24px
3XL| 32px
4XL| 40px
5XL| 48px
6XL| 64px

Mobile horizontal padding: 16px.

Tablet: 24px.

Desktop: 32px.

3.5 Corner radius

Element| Radius
Small controls| 8px
Inputs| 10px
Buttons| 10px
Cards| 14px
Main composer| 18px
Bottom sheets| 20px top corners
Dialogs| 16px
Video preview| 12px

Avoid excessively rounded pill-shaped everything.

3.6 Borders and elevation

Borders:

- Standard: 1px.
- Focus: 2px accent outline with sufficient contrast.
- Dividers: 1px.

Elevation:

- Level 0: flat background.
- Level 1: subtle surface separation.
- Level 2: dropdowns and floating menus.
- Level 3: dialogs and bottom sheets.

Avoid heavy shadows and glass effects.

3.7 Iconography

Use consistent Lucide-style line icons.

Rules:

- 20px standard icons.
- 18px compact icons.
- 24px primary navigation icons.
- 1.75px stroke.
- No emoji as interface icons.
- Every icon-only button requires an accessible label.

3.8 Reusable component library

Buttons

Primary:

- Accent background.
- Dark text.
- 48px mobile height.
- Full width where appropriate.

Secondary:

- Neutral surface.
- Standard border.

Tertiary:

- Text-only action.

Destructive:

- Clearly identifiable danger styling.

States:

- Default.
- Hover.
- Pressed.
- Keyboard focus.
- Disabled.
- Loading.

Disabled controls must not look like active controls.

Inputs

- Minimum height: 48px.
- Clear label above.
- Optional helper text below.
- Error message below the input.
- Focus border.
- Support multiline Bengali and English.

States: empty, filled, focused, invalid, disabled, read-only.

Chips

Used for categories, filters, tags and selections.

Height: 34px.

Selected state: accent border and subtle accent-tinted background.

Cards

Flat surface with one border. Never put multiple unnecessary cards inside one another.

Tabs

- Underline or subtle filled active indicator.
- Minimum touch target: 44px.
- Horizontal scrolling when necessary.

Bottom sheets

- Maximum height: 90vh.
- Drag handle.
- Close button.
- Sticky footer when actions are required.
- Scrollable content.

Toasts

- Bottom placement above mobile navigation.
- Maximum width: 420px.
- Duration: 3–4 seconds.
- Errors remain until dismissed when user action is required.

Dialogs

Use for destructive confirmations and important decisions only.

Video player

Required controls:

- Play / pause.
- Timeline.
- Current time / duration.
- Mute / volume.
- Fullscreen.
- Download where appropriate.

Upload slot

States:

- Empty.
- File selected.
- Uploading.
- Processing.
- Ready.
- Failed.
- Removing.

Skill card

Displays:

- Skill name.
- Short description.
- Tags.
- Preview.
- Official / My Skill label.
- Use or View action.

Template card

Displays:

- Muted looping preview.
- Title.
- Short description.
- Skill.
- Aspect ratio.
- Save action.
- Use this template action.

API key health card

Displays:

- Masked key identifier.
- Provider.
- Health status.
- Last checked.
- Available models or model-discovery status.
- Primary management action.

Health states:

- Healthy.
- Checking.
- Rate limited.
- Invalid.
- Permission denied.
- Unavailable.

Model picker

Options:

- Auto (Best model).
- Available models discovered through the configured key.
- Search when model count is large.
- Model capability information when available.

Never show fabricated model availability.

---

4. SCREEN-BY-SCREEN SPECIFICATION

4.1 HOME — TEMPLATE FEED

Purpose

Help users discover a ready-made visual style and begin creating a video with minimal effort.

Layout

Zone A — Top bar

- 60px height.
- Product logo or Home title.
- Profile avatar on right.

Zone B — Heading

- Title: "Explore templates"
- Subtitle: "Start with a style you love."

Zone C — Search

- 48px height.
- Placeholder: "Search templates..."
- Search icon.
- Clear button when populated.

Zone D — Category chips

Categories:

- All
- Explainer
- Product
- Quotes
- Social
- Documentary

Allow horizontal scrolling.

Zone E — Feed controls

- Trending
- New

Use a compact segmented selector.

Zone F — Template feed

Each template item includes:

1. Preview video.
2. Template title.
3. Description.
4. Skill name.
5. Aspect ratio.
6. Save/bookmark action.
7. Primary button: "Use this template".

Mobile:

- Single-column feed.
- Preview ratio determined by template.
- Maximum width: available content width.
- Feed spacing: 20px.

Desktop:

- Two-column or three-column responsive feed.
- Keep video previews large enough to inspect.

Exact microcopy

Heading:
"Explore templates"

Subtitle:
"Create something great, starting with a style."

Search:
"Search templates..."

Primary action:
"Use this template"

Save action:
"Save template"

Saved action:
"Saved"

Empty state:
"No templates yet"

Description:
"New creative styles will appear here when they're published."

Search empty:
"No templates found"

Description:
"Try another search or category."

Offline:
"You're offline"

Description:
"Reconnect to load the latest templates. Your saved content may still be available."

Loading:
Use skeleton preview rectangles, title bars and metadata placeholders.

Error:
"Couldn't load templates"

Action:
"Try again"

Interactions

- Tapping a preview opens a larger preview.
- Tapping Use this template opens New Project.
- The selected template automatically supplies its associated Skill and style.
- If the Skill is unavailable, show an explanation and request another Skill.
- Bookmark updates the saved-template collection.
- Trending/New changes ordering.
- Search uses debounced input.
- Only the visible preview video should autoplay.

Performance requirements

- Muted autoplay.
- Plays inline.
- Pause when outside the visible viewport.
- Pause when the tab is hidden.
- Lazy-load video sources.
- Use lightweight posters before video loading.
- Never load every preview video simultaneously.

---

4.2 NEW PROJECT — MAIN COMPOSER

Purpose

This is the most important screen in the application.

It should feel like a clean creative workspace, not a complicated settings form.

Overall layout

Mobile:

- Single column.
- 16px horizontal padding.
- Composer fills available width.
- Sticky Create button near the bottom, above navigation.

Desktop:

- Centered content.
- Maximum width: 900px.
- Composer width: 100%.

Zone A — Header

Title:
"Create a video"

Subtitle:
"Turn your idea into motion."

Zone B — Skill selector

The Skill selector must be the first major element.

Label:
"Choose a Skill"

Selected state:

- Skill icon or neutral visual.
- Skill name.
- Short description.
- Official / My Skill indicator.
- Change button.

Placeholder:
"Select a Skill to continue"

Helper:
"A Skill defines how your video will look and move."

If missing:
"Choose a Skill before creating your video."

Action:
"Browse Skills"

Open a bottom sheet on mobile and a centered dialog or side panel on desktop.

Skill selection must be mandatory.

Zone C — Content composer

Decision: use two stacked fields, not tabs.

Reason:
A description and a script often work together. Tabs would hide one field and make their relationship unclear.

Main composer:

Field 1 — Describe

Label:
"Describe"

Badge:
"Optional"

Placeholder:
"Describe the video you want to create. Include visual style, mood, scenes or any special instructions."

Helper:
"Tell the AI how you want the video to look."

Multiline field:

- Minimum height: 100px.
- Expand naturally.
- Optional.

Field 2 — Script

Label:
"Script"

Badge:
"Recommended"

Placeholder:
"Paste your narration, dialogue or on-screen text here..."

Helper:
"Your script guides the video's message and scene content."

Multiline field:

- Minimum height: 150px.
- Expandable.
- Supports Bengali and English.
- Preserve paragraph breaks.

Relationship:

- Describe controls creative direction.
- Script controls the content and message.
- If both are supplied, use both.
- If only one is supplied, the AI should still be able to proceed.
- A project must contain meaningful creation input, not just whitespace.

Zone D — Reference uploads

Two separate upload slots.

1. Reference Video

Label:
"Reference Video"

Description:
"Upload a video to guide the visual style."

Supported purpose:

- Colors.
- Typography.
- Pacing.
- Transitions.
- Caption appearance.
- Composition.

Do not imply that the AI will reproduce copyrighted content exactly. The intended use is style guidance.

Empty state:
"Add a reference video"

Button:
"Choose video"

Helper:
"Your reference is used to analyze visual style, not as the final video."

Uploading:
"Uploading reference..."

Processing:
"Analyzing visual style..."

Ready:
"Reference ready"

Actions:
"Replace"
"Remove"

Error:
"Couldn't process this video. Try another file."

2. Voice

Label:
"Voice recording"

Description:
"Use your own voice as the video's narration."

Empty state:
"Add your voice recording"

Buttons:
"Upload audio"
"Record voice"

Recording interface:

- Microphone permission request.
- Recording indicator.
- Timer.
- Pause / resume where supported.
- Stop.
- Preview.
- Retake.

States:

- Awaiting permission.
- Recording.
- Uploading.
- Processing.
- Ready.
- Failed.

Ready:
"Voice recording ready"

Helper:
"Your voice will guide narration timing and caption synchronization."

Important privacy note:
"Your files are used for this project. You control when they are removed."

File limits

First-release design defaults:

Reference video:

- Maximum 100 MB.
- Maximum duration: 120 seconds.
- MP4 and WebM.

Voice:

- Maximum 25 MB.
- Maximum duration: 10 minutes.
- MP3, WAV, M4A and supported browser-recorded audio formats.

Show actual supported formats and size limits from the backend capabilities. Never present an unsupported format as accepted.

Zone E — Video options

Heading:
"Video settings"

Use compact controls in two-column rows where space allows.

Aspect ratio

Options:

- 9:16 — Vertical.
- 1:1 — Square.
- 16:9 — Landscape.
- 4:5 — Portrait.

Default:
9:16.

Display small visual ratio previews.

Video length

Label:
"Duration"

Options:

- 15 seconds.
- 30 seconds.
- 60 seconds.
- Custom, if supported.

Default:
30 seconds.

If voice duration is longer than selected video duration, show:
"Your voice recording is longer than the selected duration."

Offer:
"Match voice duration"

Do not silently cut narration.

Sound effects

Label:
"Sound effects"

Toggle:
On / Off.

Default:
On.

Helper:
"Add suitable sound effects to important moments."

Captions

Label:
"Captions"

Toggle:
On / Off.

Default:
On.

Helper:
"Generate synchronized captions from your script or voice."

Zone F — Advanced settings

Expandable section.

Label:
"Advanced settings"

Default:
Collapsed.

Contains:

Resolution

- 720p.
- 1080p.
- Other resolutions only when supported.

Default:
1080p.

Frame rate

- 24 FPS.
- 30 FPS.
- 60 FPS.

Default:
30 FPS.

Unsupported combinations must be disabled with an explanation.

Zone G — Readiness and generation summary

Before creation, show a small summary:

"Your video"

- Selected Skill.
- Aspect ratio.
- Duration.
- Resolution.
- Captions.
- Sound effects.

Readiness checklist:

- Skill selected.
- API key available.
- Required rendering modules installed.
- Valid creation input.

Use concise inline warnings instead of multiple alert cards.

Missing Skill:
"Select a Skill to continue."

Missing API key:
"Add a Gemini API key in Settings."

Missing modules:
"Video tools need to be installed before you can create a video."

Primary action

Button:
"Create video"

Height:
52px.

Full width on mobile.

Disabled when required prerequisites are missing.

Loading:
"Preparing your project..."

Once clicked:

- Validate inputs.
- Confirm model and API readiness.
- Confirm rendering capabilities.
- Create a persistent project record.
- Start generation.

Do not allow accidental duplicate submissions.

---

4.3 SKILL SELECTOR

Purpose

Allow users to choose the creative instruction package that controls video generation.

Layout

Mobile:

- Bottom sheet.
- Maximum 90vh.
- Search at top.
- Official and My Skills sections.

Desktop:

- Centered dialog, maximum width 760px.

Header:
"Choose a Skill"

Subtitle:
"Every video starts with a creative direction."

Tabs:

- Official Skills.
- My Skills.

Skill item:

- Name.
- Description.
- Tags.
- Preview thumbnail.
- Selected indicator.

Actions:
"Preview"
"Use Skill"

Empty My Skills:
"You haven't created a Skill yet."

Action:
"Create your first Skill"

Unavailable Skill:
"This Skill is currently unavailable."

Interactions:

- Selecting a Skill updates the composer.
- Opening a Skill displays details.
- Changing a Skill after writing a script must not clear the user's input.
- Selected Skill persists with the project.

---

4.4 GENERATION EXPERIENCE

Purpose

Communicate real progress and keep the user confident during long-running creation.

Layout

Header:

- Project name.
- Cancel action.

Main:

- Large restrained animated activity indicator.
- Current stage.
- Progress indicator.
- Short explanation.

Stages:

1. Understanding your idea.
2. Planning the video.
3. Building scenes.
4. Creating motion.
5. Rendering video.
6. Finalizing your project.

Use real backend stage events where available.

Never invent exact progress percentages when the engine cannot measure them.

If only stage-based progress is available, use a stage indicator rather than a misleading percentage.

Microcopy

Initial:
"Understanding your idea..."

Planning:
"Planning your scenes..."

Building:
"Bringing your scenes to life..."

Rendering:
"Rendering your video..."

Finalizing:
"Finishing the final details..."

Long-running:
"This is taking a little longer than expected. Your project is still processing."

Cancel:
"Cancel generation"

Confirmation:
"Cancel this generation?"

Buttons:
"Keep working"
"Cancel project"

Cancellation must not delete the saved project automatically.

Error state

Title:
"Something went wrong"

Description:
"Your video couldn't be completed."

Actions:
"Try again"
"Back to project"

If the error is caused by API quota:
"Your API key has reached its usage limit. Switch to another available key or try again later."

If the error is caused by rendering:
"The rendering process stopped unexpectedly."

Show technical details only under:
"View error details"

---

4.5 RESULT / PROJECT SCREEN

Purpose

Present the finished video and provide a simple path to revisions.

Layout

Zone A — Header

- Project name.
- Back to projects.
- More menu.

Zone B — Video player

- Large preview.
- Original aspect ratio.
- Play/pause.
- Timeline.
- Volume.
- Fullscreen.

Zone C — Primary actions

Buttons:

- Download video.
- Share.
- More.

Download must use the original rendered output.

Show download progress where necessary.

Zone D — Ask for changes

Label:
"Make it better"

Placeholder:
"Tell the AI what you'd like to change..."

Examples:

- "Make the opening more dramatic."
- "Use larger captions."
- "Slow down the transitions."

Button:
"Apply changes"

The user must be able to revise without losing the previous version.

Zone E — Version history

Display:

- Version number.
- Creation date.
- Short change summary.
- Preview.
- Restore version.

Default:
Newest version first.

Restoring a version must not overwrite another version.

Zone F — Project details

Display:

- Project name.
- Selected Skill.
- Aspect ratio.
- Duration.
- Resolution.
- FPS.
- Creation date.
- Reference files, where available.

Zone G — Project actions

More menu:

- Rename project.
- Duplicate project.
- Export details.
- Delete project.

Delete confirmation:
"Delete this project?"

Description:
"This will remove the project and its associated saved files. This action cannot be undone."

Buttons:
"Keep project"
"Delete project"

Result states

Processing:
Show the generation interface.

Completed:
Show the video player.

Failed:
Show retry and error details.

Missing output:
"Your project is complete, but the video file is unavailable."

Action:
"Try to recover video"

---

4.6 SKILL LIBRARY

Placement decision

Skills must live inside Profile, not as another primary navigation destination.

Reasons:

1. The navigation must remain limited to three destinations.
2. Skills are reusable personal assets.
3. Users primarily interact with Skills while creating a project.
4. The New Project composer already provides direct Skill access.

Profile contains:

- Official Skills.
- My Skills.

Layout

Header:
"Skills"

Subtitle:
"Your reusable creative instructions."

Tabs:

- Official.
- My Skills.

Search:
"Search Skills..."

Primary action:
"Create Skill"

Skill cards:

- Name.
- Description.
- Tags.
- Preview.
- Official / Personal label.
- Open action.

Empty:
"No personal Skills yet."

Description:
"Create your own creative instructions and reuse them in future projects."

Action:
"Create a Skill"

---

4.7 SKILL DETAIL

Purpose

Explain exactly what a Skill does before a user applies it.

Layout

Top:

- Skill name.
- Owner label.
- Tags.

Main:

- Preview video or image.
- Description.
- What this Skill creates.
- Visual style.
- Caption style.
- Pacing.
- Example prompts.

Instruction preview:
Show formatted Markdown in a readable document surface.

Actions:

- Use this Skill.
- Edit Skill (owner only).
- Duplicate Skill.
- Export SKILL.md.

Official Skills cannot be edited directly.

Instead:
"Duplicate to My Skills"

---

4.8 CREATE / EDIT SKILL

Purpose

Allow users to create reusable AI video instructions.

Layout

Header:
"Create a Skill"

Subtitle:
"Define how your videos should look and feel."

Section 1 — Basic information

Name:
"Skill name"

Placeholder:
"e.g. Cinematic Product Teaser"

Description:
"What does this Skill create?"

Tags:
"Add tags"

Section 2 — Instructions

Label:
"Instructions"

Large Markdown editor.

Placeholder:
"Describe the rules the AI should follow when creating videos..."

Support:

- Headings.
- Lists.
- Bold.
- Code-free Markdown.
- Bengali Unicode.
- Preview mode.

Include a simple Markdown editing toolbar.

Section 3 — Style parameters

Colors:

- Primary color.
- Secondary color.
- Background.
- Accent.

Fonts:

- English font preference.
- Bengali font preference.
- Heading font.
- Caption font.

Pacing:

- Slow.
- Balanced.
- Fast.

Caption style:

- Minimal.
- Bold.
- Highlighted keywords.
- Custom.

Transitions:

- Smooth.
- Dynamic.
- Minimal.
- Custom instructions.

These are structured preferences. The instruction document remains the authoritative Skill specification.

Section 4 — Example prompts

Label:
"Example prompts"

Allow multiple examples.

Button:
"Add example"

Section 5 — Test run

Button:
"Test this Skill"

Test flow:

- Enter a sample prompt.
- Select test format.
- Generate a lightweight preview.
- Inspect output.
- Return to editor.

Test runs must be clearly separated from production projects.

Section 6 — Import / Export

Buttons:
"Import SKILL.md"
"Export SKILL.md"

Imported files must be validated before replacing existing content.

Section 7 — Save

Primary:
"Save Skill"

Secondary:
"Cancel"

Validation:

- Name required.
- Description required.
- Instructions required.

Unsaved changes dialog:
"Discard your changes?"

Buttons:
"Continue editing"
"Discard"

---

4.9 PROFILE

Purpose

A central location for personal creative assets and account information.

Layout

Zone A — Profile identity

- Avatar.
- Display name.
- Email.
- Edit profile.

Zone B — My Projects

Heading:
"My Projects"

Display:

- Project count.
- Recent projects.
- Grid/list switch.
- Search.
- Filters.

Filters:

- All.
- Completed.
- Processing.
- Failed.

Project card:

- Video thumbnail.
- Title.
- Duration.
- Date.
- Status.

Actions:

- Open.
- Rename.
- Delete.

Empty:
"No projects yet."

Description:
"Your creations will appear here."

Action:
"Create your first video"

Zone C — My Skills

- Skill count.
- Recent Skills.
- View all.
- Create Skill.

Zone D — Saved Templates

- Saved template count.
- Preview.
- Open.
- Remove saved item.

Zone E — Usage overview

Show:

- Total projects created.
- Total completed videos.
- Approximate local storage used.
- Recent generation activity.
- API usage information where available.

Never present estimated token usage as verified billing data.

Zone F — Settings

List:

- Settings.
- Help and support.
- About.

Settings must be easy to locate but visually secondary to creative assets.

---

4.10 SETTINGS

General layout

Desktop:

- Settings navigation on the left.
- Main content on the right.
- Maximum content width: 1000px.

Mobile:

- Settings category list.
- Tap a category to open its individual screen.
- Back navigation at the top.

Settings categories:

1. Account
2. Gemini API Keys
3. Models and Defaults
4. Video Defaults
5. Memory
6. Storage and Tools
7. Appearance
8. Language
9. Privacy and Data
10. About and Legal
11. Danger Zone

A. Account

Fields:

- Avatar.
- Display name.
- Email.
- Authentication method.
- Account status.

Actions:
"Edit profile"
"Sign out"

B. Gemini API Keys

This is a core product feature.

Header:
"Gemini API keys"

Description:
"Connect your own Google Gemini API keys to power video creation."

Primary action:
"Add API key"

Key card:

- Key nickname.
- Masked key.
- Health indicator.
- Provider.
- Last checked.
- Model discovery status.

Health states:

Healthy:
"Connected"

Checking:
"Checking connection..."

Invalid:
"Invalid API key"

Quota:
"Usage limit reached"

Unavailable:
"Service temporarily unavailable"

Actions:

- Test key.
- Rename.
- Set priority.
- Enable / disable.
- Remove.

Multiple keys:

- Allow multiple keys.
- Automatic switching.
- Manual priority order.
- Retry with another eligible key after recoverable failures.
- Never repeatedly retry a permanently invalid key.

Important switching rules:

- Switch keys only when appropriate.
- Respect rate limits and retry-after information.
- Avoid switching on ordinary content errors.
- Do not silently change provider or account ownership.
- Display which key is currently being used in the generation details.

API key storage:

- Keep keys client-side.
- Never send keys to the template publishing backend.
- Never include keys in analytics, logs or error messages.
- Protect local storage through an appropriate secure-storage design.
- Explain that browser-side storage cannot fully protect a key from malicious scripts or a compromised device.
- Provide an option to remove all stored keys.

Add key form:

Title:
"Add Gemini API key"

Input:
"Paste your API key"

Helper:
"Your key connects this app to Google's Gemini services."

Link:
"Get a Gemini API key"

Buttons:
"Test and save"
"Cancel"

C. Models and Defaults

Header:
"Models and defaults"

Model selection:

- Auto (Best model).
- Discovered models.

Auto behavior:
Choose the best available model based on supported capabilities, availability and the current task.

Do not promise that every model supports every operation.

Additional controls:

- Preferred planning model, if supported.
- Preferred generation model, if supported.
- Model discovery refresh.
- Per-task fallback settings.

Show unavailable models as unavailable, not selectable.

D. Video Defaults

Settings:

- Aspect ratio.
- Resolution.
- FPS.
- Captions default.
- Sound effects default.
- Default duration.

Default values:

- 9:16.
- 1080p.
- 30 FPS.
- Captions On.
- Sound effects On.
- 30 seconds.

Button:
"Save preferences"

E. Memory

Header:
"AI Memory"

Description:
"Let the AI remember your creative preferences for future projects."

Controls:

- Enable / disable memory.
- View saved preferences.
- Edit preference.
- Delete individual preference.
- Clear all memories.

Memory item:

- Preference name.
- Saved content.
- Last updated.

Example:
"Prefers bold captions and fast-paced transitions."

Empty:
"No saved preferences yet."

Important:
Memory is not the same as project history. Users must understand that deleting a project does not necessarily delete saved preferences.

F. Storage and Tools

Header:
"Video tools"

Description:
"Rendering tools run in your browser and may need a one-time download."

Important implementation boundary:
A browser application cannot install arbitrary system-level software onto the user's phone. Treat tools as browser-compatible rendering modules, such as WASM packages, workers and cached assets.

Display modules individually.

Each module:

- Name.
- Description.
- Version.
- Size.
- Installation status.
- Update availability.
- Remove action.

States:

- Not installed.
- Downloading.
- Installing.
- Ready.
- Update available.
- Failed.
- Unsupported browser.

Progress:

- Downloaded amount.
- Total size.
- Progress bar.

Buttons:
"Install"
"Update"
"Remove"

Installation must be resumable where technically possible.

Do not claim a module is installed until it has passed verification.

Show browser compatibility information.

G. Appearance

Options:

- Light.
- Dark.
- System.

Default:
System.

Preview the selected appearance.

H. Language

Options:

- English.
- বাংলা (Bengali).

Default:
English.

Changing language must translate the complete application interface, not just navigation.

Bengali user-generated content must remain unchanged when changing interface language.

I. Privacy and Data

Options:

- Export account data.
- Export projects and Skills.
- Manage stored files.
- Clear local cache.
- Review data processing information.

Show clearly which information is stored locally and which information is stored on the application backend or sent to external AI providers.

J. About and Legal

Items:

- Product version.
- Terms of service.
- Privacy policy.
- AI usage disclosure.
- Third-party licenses.
- Contact support.

K. Danger Zone

Group all destructive actions here.

Actions:

- Delete all projects.
- Delete all personal Skills.
- Remove all API keys.
- Clear AI memory.
- Delete account.

Every destructive action requires an explicit confirmation dialog.

Account deletion must explain what is deleted, what may be retained for legal obligations, and the expected completion process.

---

4.11 ONBOARDING AND FIRST RUN

Maximum three steps.

Step 1 — Welcome

Heading:
"Create videos from your ideas."

Description:
"Turn a simple description or script into animated videos, right in your browser."

Visual:
A clean product preview, not a stock illustration.

Button:
"Get started"

Secondary:
"I already have an account"

Step 2 — Gemini API key

Heading:
"Connect your Gemini API key"

Description:
"Bring your own API key to power video generation. You control your connection and usage."

Input:
"Paste Gemini API key"

Link:
"Get an API key from Google"

Buttons:
"Test and continue"
"Skip for now"

Skipping must be permitted, but the composer remains unavailable for generation until a valid key exists.

Step 3 — Video tools

Heading:
"Prepare your video workspace"

Description:
"Download the rendering tools needed to create videos in your browser."

Show:

- Required modules.
- Total download size.
- Progress bar.
- Installation status.

Button:
"Install video tools"

Secondary:
"Do this later"

Do not block browsing templates if installation is deferred.

First Home state

After onboarding:

- Empty template feed if no official templates exist.
- Clear heading.
- Small explanation.
- One primary action to create a video.
- A secondary action to browse Skills.

No promotional banner.
No artificial activity feed.
No fake template content.

---

4.12 ADMIN PANEL

Separate route: "/admin"

Access:
Role-based authorization only.

Desktop-first but responsive.

Admin navigation

A compact internal navigation:

- Overview.
- Templates.
- Official Skills.
- Reports.

This is a separate administrative interface and does not add user-facing navigation destinations.

A. Overview

Show:

- Published templates.
- Total users.
- Projects created.
- Completed generations.
- Recent reports.

Use simple numbers and small trend indicators.

Avoid complex analytics dashboards in the first release.

B. Templates

Table/list fields:

- Preview.
- Template title.
- Category.
- Associated Skill.
- Aspect ratio.
- Status.
- Updated date.

Actions:

- Create.
- Edit.
- Preview.
- Publish.
- Unpublish.
- Delete.

Template editor:

Basic:

- Title.
- Description.
- Category.
- Tags.

Media:

- Preview video upload.
- Poster image.
- Preview playback.
- Aspect ratio.

Skill:

- Select an Official Skill.

Publishing:

- Draft.
- Published.
- Unpublished.

Ordering:

- Trending priority.
- Newest.
- Manual featured position.

Featured templates must not be confused with algorithmically trending templates.

Preview:
Show exactly how the template will appear in the public Home feed.

Primary action:
"Publish template"

C. Official Skills

List:

- Name.
- Description.
- Version.
- Status.
- Updated date.

Actions:

- Create.
- Edit.
- Preview.
- Publish.
- Unpublish.

Official Skills must have versioning.

Updating a published Skill must not unexpectedly change the behavior of existing projects. Existing projects should retain their recorded Skill version or snapshot.

D. Reports and Flags

List:

- Report ID.
- Report type.
- Related template or Skill.
- Date.
- Status.

Actions:

- Review.
- Dismiss.
- Unpublish content.
- Resolve.

No complicated moderation workflow is needed for the first release.

E. Basic Usage

Metrics:

- Total users.
- Active users.
- Published templates.
- Official Skills.
- Project creation count.
- Completed generation count.

Do not expose users' API keys or private project content through analytics.

---

4.13 SYSTEM-LEVEL PATTERNS

These patterns must be reused across the application.

Toast notifications

Examples:
"Changes saved"
"Template saved"
"Skill removed"
"Video downloaded"

Errors:
"Something went wrong. Please try again."

Confirmation dialogs

Used for:

- Delete.
- Cancel generation.
- Remove API key.
- Discard changes.
- Clear memory.

Bottom sheets

Used for:

- Skill selection.
- Template preview actions.
- Mobile filters.
- Upload source selection.
- Quick actions.

Empty states

Each empty state includes:

1. Short heading.
2. One explanatory sentence.
3. One useful action.

Never fill empty states with decorative graphics.

Skeletons

Use neutral blocks matching the final layout.

No flashing animation.

Error pages

Include:

- What failed.
- Whether user data is safe.
- A recovery action.

Offline state

Small persistent status:
"You're offline"

Keep locally available projects accessible when possible.

Permission prompts

Microphone:
"Allow microphone access to record your voice."

File access:
"Choose a file from your device."

Do not request permissions before the user initiates the related action.

Module installation sheet

Show:

- Module name.
- Purpose.
- Download size.
- Progress.
- Cancel.
- Retry.

API rate-limit message

"Your current API key has reached its usage limit."

Actions:
"Switch key"
"Try again later"

Do not repeatedly retry an exhausted key.

Long-running task indicator

A compact persistent indicator showing:

- Project name.
- Current stage.
- Open project action.

It must not cover the bottom navigation.

---

5. USER FLOWS

Flow 1 — First-time user

1. Open application.
2. See Welcome screen.
3. Continue.
4. Add Gemini API key.
5. Test key.
6. Save key.
7. Install required rendering modules.
8. Complete onboarding.
9. Open Home.
10. Browse templates.
11. Select New Project.
12. Choose a Skill.
13. Enter description or script.
14. Configure video settings.
15. Create video.

If the user skips API setup or installation, allow browsing but explain what is needed before generation.

Flow 2 — Make a video from a template

1. Open Home.
2. Search or browse categories.
3. Open a template preview.
4. Tap "Use this template".
5. Open New Project.
6. Automatically select the associated Skill.
7. Preload relevant style settings.
8. Enter script.
9. Review options.
10. Tap "Create video".
11. View generation stages.
12. Receive completed video.
13. Download or share.

The template must never overwrite the user's own defaults without confirmation.

Flow 3 — Make a video with reference video and voice

1. Open New Project.
2. Select a Skill.
3. Add description.
4. Paste script if available.
5. Upload reference video.
6. Wait for style analysis.
7. Upload or record voice.
8. Wait for audio processing.
9. Review detected voice duration.
10. Choose aspect ratio.
11. Enable captions.
12. Configure remaining options.
13. Create video.
14. AI analyzes reference style.
15. AI plans scenes and timing.
16. AI generates motion and captions.
17. Renderer produces final video.
18. User previews the result.
19. User downloads or requests changes.

If the reference and Skill instructions conflict, the application should show which style settings take priority rather than silently combining contradictory instructions.

Flow 4 — Create and use a personal Skill

1. Open Profile.
2. Open My Skills.
3. Tap Create Skill.
4. Enter name and description.
5. Write Markdown instructions.
6. Configure visual style.
7. Add example prompts.
8. Run Test.
9. Inspect preview.
10. Edit if necessary.
11. Save Skill.
12. Open New Project.
13. Select My Skills.
14. Choose the created Skill.
15. Generate a video.

Flow 5 — Admin publishes a template

1. Authorized admin signs in.
2. Open "/admin".
3. Open Templates.
4. Tap Create Template.
5. Enter title and description.
6. Select category.
7. Upload preview video.
8. Upload poster.
9. Select Official Skill.
10. Choose aspect ratio.
11. Preview the feed appearance.
12. Save as draft.
13. Publish.
14. Template becomes available on Home after publication and feed refresh.

---

6. MOTION SPECIFICATION

Motion should feel purposeful and restrained.

6.1 Timing

Interaction| Duration
Button press| 100ms
Hover state| 120ms
Chip selection| 140ms
Dropdown| 160ms
Bottom sheet| 240ms
Dialog| 180ms
Page transition| 180ms
Toast| 180ms
Skeleton shimmer| 1200–1600ms

6.2 Easing

Use:

- Standard: ease-out.
- Entry: cubic ease-out.
- Exit: ease-in.
- Spring-like motion only for small interactive elements.

Avoid bouncing or overshooting on professional screens.

6.3 AI working animation

Design:

- A small animated sequence of connected horizontal bars or a restrained moving indicator.
- Accent color appears only during active generation.
- Current stage changes smoothly.
- No spinning robot.
- No glowing brain.
- No random particles.

The animation must reflect real processing activity.

If the backend is waiting, communicate waiting rather than pretending the AI is actively working.

6.4 Feed autoplay

- Muted.
- Inline.
- Only visible items play.
- Pause when less than the defined visibility threshold is met.
- Pause when the browser tab is hidden.
- Respect data-saving settings.
- Never autoplay audio.

6.5 Page transitions

Use subtle opacity and short vertical movement.

Do not animate entire page contents unnecessarily.

6.6 Reduced motion

Respect "prefers-reduced-motion".

When enabled:

- Remove nonessential movement.
- Disable continuous shimmer.
- Replace animated transitions with immediate state changes.
- Keep meaningful progress indicators.

---

7. RESPONSIVE BEHAVIOR

7.1 Phone — 360px to 767px

Priority device: low-end Android.

Rules:

- One-column layout.
- 16px horizontal padding.
- Bottom navigation.
- Full-width primary actions.
- Bottom sheets instead of complex dialogs.
- Touch targets minimum 44×44px.
- Composer fields stack vertically.
- Video options use compact rows.
- Advanced settings collapsed by default.
- Skill cards use compact list layouts.
- No horizontal page scrolling.

At 360px, the interface must remain usable without clipping or shrinking text excessively.

7.2 Tablet — 768px to 1023px

Rules:

- Wider content area.
- Two-column template feed where appropriate.
- Composer remains centered.
- Navigation rail may expand.
- Settings can use a two-column structure.
- Project library can use a wider grid.

7.3 Desktop — 1024px and above

Rules:

- Fixed left rail.
- Top bar.
- Centered content.
- Template feed: 2–3 columns.
- Project library: 3–4 columns.
- Composer maximum width: 900px.
- Settings left navigation and right content.
- Admin panel uses desktop tables and side-by-side editing where useful.

Desktop must not simply stretch mobile controls across the entire screen.

---

8. ACCESSIBILITY AND PERFORMANCE CHECKLIST

8.1 Accessibility

- WCAG 2.2 AA target.
- Text contrast minimum 4.5:1 for normal text.
- Large text contrast minimum 3:1.
- Visible keyboard focus.
- Screen-reader labels for icon-only controls.
- Logical keyboard navigation.
- Semantic headings.
- Accessible dialogs and sheets.
- Correct focus management.
- Escape closes dismissible dialogs.
- Keyboard-operable video controls.
- Captions and transcripts where appropriate.
- Large text support.
- Bengali Unicode support.
- No color-only status communication.
- Minimum 44px touch targets.
- Accessible error messages.
- Form labels must remain visible.
- Support reduced motion.

8.2 Performance

Target: smooth operation on low-end Android devices.

Home feed

- Lazy-load images.
- Lazy-load video sources.
- Use posters before playback.
- Play only visible videos.
- Limit concurrent video decoding.
- Avoid excessive DOM elements.
- Paginate templates.
- Debounce search.

Composer

- Avoid loading rendering modules until necessary.
- Do not analyze uploads repeatedly.
- Show file-processing feedback.
- Keep text input responsive.
- Avoid unnecessary re-renders.

Video generation

- Run heavy rendering tasks in Web Workers where supported.
- Keep the interface responsive.
- Release temporary memory.
- Revoke temporary object URLs.
- Clean up unused media resources.
- Preserve project state during long-running operations.

Storage

- Use browser-appropriate persistent storage.
- Handle quota errors.
- Explain storage requirements.
- Detect unavailable storage capabilities.
- Never assume browser storage is permanent.

Network

- Retry only recoverable failures.
- Use backoff for rate limits.
- Avoid duplicate API requests.
- Cache static assets.
- Use resumable downloads where possible.

Performance targets

Area| Target
Initial shell| Under 2.5s on a reasonable mobile connection
Main interaction response| Under 100ms where practical
Button feedback| Under 100ms
Feed scrolling| Target 55–60 FPS
Search response| 200–300ms after debounce
Lazy media| Load only near viewport
Navigation| Immediate visual feedback

These are design targets, not guaranteed hardware-independent results.

---

9. ASSUMPTIONS AND OPEN QUESTIONS DECIDED

The following decisions are made so the engineering team can begin without additional clarification.

9.1 Product assumptions

1. Motion Studio is a public commercial application.
2. Users primarily use Android phones.
3. English is the initial interface language.
4. Bengali is fully supported through Unicode.
5. Users bring their own Gemini API keys.
6. Multiple API keys are supported.
7. Official content is managed by administrators.
8. Users can create personal Skills.
9. Skills are mandatory for video generation.
10. Projects have persistent version history.

9.2 Architecture-related design assumptions

1. Rendering happens in the user's browser.
2. Rendering tools are downloaded as browser-compatible modules.
3. Modules are cached locally rather than installed as native phone applications.
4. Gemini requests are made through an appropriate client-side integration.
5. Admin publishing and public template delivery require a backend.
6. Project persistence should be designed independently of temporary browser memory.
7. Users must receive a clear explanation of local versus remote processing.
8. The browser cannot guarantee protection of locally stored API keys against XSS or device compromise.
9. API key health and model discovery depend on actual provider capabilities and permissions.
10. Automatic switching must follow explicit error classification and retry rules.

9.3 First-release scope decisions

Included:

- Three primary navigation destinations.
- Template feed.
- Search and category filtering.
- Skill selector.
- Personal and official Skills.
- Markdown Skill editor.
- Reference video upload.
- Voice upload and recording.
- Video configuration.
- Generation progress.
- Result player.
- Version history.
- Ask-for-changes interface.
- Profile and project library.
- Multiple Gemini keys.
- Automatic key switching.
- Model discovery.
- Settings.
- Basic onboarding.
- Browser module management.
- Basic admin panel.
- English and Bengali-ready typography and content support.

Deferred:

- Collaborative projects.
- Team workspaces.
- Real-time multi-user editing.
- Social community feed.
- Public user-created template marketplace.
- Advanced timeline editor.
- Complex analytics.
- Subscription billing and usage-based payment management.
- Mobile native applications.

9.4 Important technical boundaries

The design must not promise capabilities that browsers cannot guarantee.

Local rendering: Some mobile browsers have memory and codec limitations. The UI must detect unsupported capabilities and offer a clear explanation.

Voice synchronization: Audio-driven scene timing depends on actual speech analysis. Do not promise perfect automatic synchronization.

Reference analysis: A reference video provides style guidance, not guaranteed frame-by-frame reproduction.

API keys: Client-side storage has security limitations. Do not describe browser-local keys as completely secure.

Model discovery: Only show models actually available to the user's key.

Progress: Show real stages and real progress data where available.

Storage: Local files can be removed by browser storage cleanup or device limitations. Provide appropriate warnings and export options.

---

10. HANDOFF SUMMARY FOR THE BUILDER

These are the 15 rules that must never be broken.

Rule 01 — Three destinations only

Home, New Project and Profile. Never add another primary navigation item.

Rule 02 — Skill is mandatory

A project cannot start video generation without a selected Skill.

Rule 03 — Composer is the product's center

New Project must receive the most design attention and remain beginner-friendly.

Rule 04 — Description and Script are separate

Use two stacked fields. Description is optional; script is independently editable.

Rule 05 — Preserve user input

Changing Skills, templates or settings must never unexpectedly erase a user's script or description.

Rule 06 — Reference video and voice are separate

They serve different purposes and require independent upload, processing and error states.

Rule 07 — One primary action per screen

Do not create competing primary buttons.

Rule 08 — Real progress only

Never fabricate generation percentages, upload completion, module installation or API health.

Rule 09 — Mobile-first at 360px

Every screen must work on a 360px Android display without horizontal overflow.

Rule 10 — One accent color

Use the defined accent sparingly. No purple-blue AI gradients, neon or glassmorphism.

Rule 11 — Bengali is a first-class language

Support Unicode throughout inputs, captions, Skill instructions, projects and interface text.

Rule 12 — API key ownership belongs to the user

Never expose keys in logs, analytics, project records or admin interfaces.

Rule 13 — Existing versions are preserved

Every revision creates a new version. Never silently overwrite previous video outputs.

Rule 14 — Admin content stays separate

Only authorized administrators can publish templates and Official Skills.

Rule 15 — Performance is a core feature

Lazy-load media, avoid unnecessary rendering work, use workers where possible and never block the interface during video processing.

---

FINAL DESIGN DIRECTION

Motion Studio should feel like a focused creative workspace.

When a beginner opens the application, the experience should be understandable immediately:

Discover a style → Choose a Skill → Describe an idea → Add a script or voice → Create a video → Refine the result.

The application must not feel like a complicated video editor, an AI chatbot with unnecessary features, or a generic SaaS dashboard.

The visual identity should communicate three things:

1. Creative freedom.
2. Professional output.
3. Simplicity and trust.

The Home feed should inspire.
The New Project composer should empower.
The Result screen should satisfy.
The Profile should organize.
The Settings should build trust.

The primary success criterion: A first-time mobile user should be able to understand how to create their first video without needing a tutorial or technical knowledge.


---

# Project Overrides (Active — Always Win Over Above Spec)

1. Backend is Firebase only: Firebase Authentication (Google sign-in) and Cloud Firestore. No other backend.
2. Reference videos and voice recordings are NOT uploaded to any server. They stay on the user's device. Remove every mention of server upload, upload percentages to a server and 100 MB server limits; use on-device file handling instead.
3. Projects, generated videos, versions and the user's personal Skills are stored on the device (IndexedDB). Firestore holds only: user profile, admin role records, published templates, official Skills, reports, saved-template ids per user.
4. Template previews are NOT video files. A template = an Official Skill reference + a Scene Plan document. Previews are played live by the app's own render engine (built later). For now, build the template card with a poster area and a placeholder preview slot.
5. "Video tools" are browser modules cached on the device, never native installs.
6. Gemini API keys are stored encrypted on the device and never sent to our backend.