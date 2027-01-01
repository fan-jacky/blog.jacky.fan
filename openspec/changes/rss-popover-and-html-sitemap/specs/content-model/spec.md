# Spec Delta

## MODIFIED Requirements

### Requirement: Globals and user authentication
Payload CMS MUST expose the `about` global (`body` Slate rich text), the `site_settings` global (`navLinks`, `footerCopyright`, `footerLinks`, `homeAbout`, and `rssPopover`), and the `users` auth collection with API keys enabled (`useAPIKey: true`) and a minimum 32-character `PAYLOAD_SECRET`.

#### Scenario: CMS boots with a short secret
- **WHEN** Payload CMS starts with `PAYLOAD_SECRET` shorter than 32 characters
- **THEN** the CMS refuses to boot

#### Scenario: Authenticated server reads via API key
- **WHEN** the web server sends `Authorization: users API-Key <key>` using `PAYLOAD_API_KEY`
- **THEN** Payload authenticates the request as that user

#### Scenario: Editor configures RSS popover content in Site Settings
- **WHEN** an authenticated editor updates `rssPopover` (`title`, `description`, `feedUrl`, `readerLinks`, `footerText`, `learnMoreLabel`, `learnMoreUrl`) in `site_settings`
- **THEN** Payload persists the group and triggers `revalidateSiteSettingsAfterChange` to purge the `site-settings` cache tag
