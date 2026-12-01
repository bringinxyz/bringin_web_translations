# Contributing translations

Thanks for helping translate Bringin. This guide is written for translators — you do not
need to know JavaScript, and you do not need access to the app's source.

Before you start a new language, **[open a "New language" issue](../../issues/new?template=new_language.md)**
to claim it. It stops two people translating Spanish in parallel.

## What you are editing

`.arb` files are JSON. Each entry is `"key": "text"`:

```json
{
  "@@locale": "en",
  "common_action_save": "Save",
  "common_error_generic": "Something went wrong. Please try again."
}
```

**Translate the text on the right. Never touch the key on the left.** The app looks
strings up by key; a changed key means the text is missing from the screen.

## Improving an existing language

1. Open `messages/<code>.arb` (e.g. `messages/de.arb`).
2. Fill in or improve the values.
3. Open a pull request.

A language doesn't have to be complete. Any key you leave out shows in English.

## Adding a new language

1. Copy `messages/en.arb` to `messages/<code>.arb`, using the
   [ISO 639-1 code](https://en.wikipedia.org/wiki/List_of_ISO_639_language_codes)
   (`de`, `es`, `fr`, `pt`…). Language codes only, no `de-AT` or `pt-BR`.
2. Change the first line to your language: `"@@locale": "de",`.
3. Translate the values. Delete lines you haven't translated rather than leaving English in them, so they're counted as missing.
4. Add a section for your language to [GLOSSARY.md](GLOSSARY.md) with the decisions you made.

That's all. There is no list of languages to update: the build finds the file.

## Before opening a pull request

If you have [Node.js](https://nodejs.org) 20 or newer:

```bash
npm ci
npm run build    # commit the dist/ changes with your pull request
npm test
```

**If you don't have Node.js, say so in the pull request** and a maintainer will run the
build for you. CI will show the check as failing until then; that's fine.

CI checks everything below and points at the exact line when something is wrong. Don't
worry about getting it green on the first push.

## Rules

### Keep `{placeholders}` exactly as they are

```json
"send_amount_label": "You send {amount}"
```

`{amount}` is replaced at runtime with a real value. Copy it verbatim and translate only the
words around it. `{betrag}` breaks the app. This is the most common way a translation
pull request fails CI.

Word order may change freely; placeholders can move anywhere in the sentence.

### Keep `<tags>` too

```json
"kyc_terms_message": "I accept the <link>terms</link>."
```

The words between `<link>` and `</link>` become a link (or bold text, etc.). Keep both tags,
spelled the same, around the words that should carry it in your language.

### Plurals

Some strings pick wording based on a number:

```json
"home_items_count": "{count, plural, =1{1 item needs review.} other{{count} items need review.}}"
```

English needs two forms. **Your language may need more** — Czech and Polish need three or
four, Arabic six. Use whichever categories your language requires:

```json
"{count, plural, one{…} few{…} many{…} other{…}}"
```

Valid categories: `=0` `=1` `=2` `zero` `one` `two` `few` `many` `other`. `other` is required.
Inside a branch you can write `{count}` or `#` for the number. If your language needs only
one form, put it all in `other`.

### Select

```json
"card_status_label": "{status, select, active{Active} frozen{Frozen} other{Unknown}}"
```

Translate the text inside the braces, never the branch names (`active`, `frozen`, `other`).

### Do not translate these

Bitcoin and banking terms used untranslated across the industry:

`Bitcoin` · `Lightning` · `sats` · `Spark` · `Liquid` · `on-chain` · `IBAN` · `BIC` · `SEPA` ·
`KYC` · `KYB` · `PIN` · `QR` · `Bringin`

If your language genuinely has an established word for one of these, mention it in the pull
request and we'll discuss.

### Never write numbers, currency or dates into a string

The app formats these itself. Amounts are always shown in European style (`€32 000,50`:
comma decimal separator, space thousands separator). Don't write `€`, digits or date
formats into translated text; if a string needs a number it already has a `{placeholder}`.

### Machine translation

A machine translator is fine as a first pass, but **read every string in context
afterwards**. This is a banking app: a mistranslated confirmation button costs someone
money. Pull requests that look like raw unreviewed machine output will be asked for a
revision.

Watch out especially for:

- Buttons vs labels. Anything ending in `_action_*` is a button: use the form your language uses on buttons.
- `send` / `receive` / `withdraw` / `deposit`, which many translators collapse into one word. They are separate flows in the app.
- Consistency: use the words agreed in [GLOSSARY.md](GLOSSARY.md).

### Length

The web app has more room than a phone, but buttons, tabs and table headers are still short.
If a natural translation of a `_action_*`, `_tab_*` or `_column_*` string is much longer than
the English, prefer a shorter wording.

## Key naming (for Bringin developers adding strings)

Flat `snake_case`, no nesting:

```
<feature>_<subfeature>_<role>[_<detail>]
```

`<feature>` mirrors the route folder under the web app's `src/app/`, so every string on a
screen greps together: `dashboard_…`, `settings_security_…`, `signup_company_…`.

Wording shared across many screens gets a domain prefix instead: `common_action_*`
(Cancel, Continue, Back), `common_error_*`, `nav_*`, `tx_label_*`, `tx_type_*`.

Roles: `_title` · `_subtitle` · `_message` · `_label` · `_hint` · `_empty` ·
`_action_<verb>` · `_error_<kind>` · `_tab_<name>` · `_column_<name>`

Every placeholder needs an `@key` block, so translators know what it will contain:

```json
"send_amount_label": "You send {amount}",
"@send_amount_label": {
  "description": "Summary line on the send review screen",
  "placeholders": {
    "amount": { "type": "String", "example": "€25,00" }
  }
}
```

Placeholders are text the app has already formatted. We don't format numbers or dates
inside messages.

English becomes public the moment it is merged. Don't merge text that reveals a feature
before it launches.

## How pull requests are reviewed

Every pull request needs:

- a green CI run, and
- **two approvals** from Bringin's reviewers: our engineers and our support team, who hear
  from users every day and know the words they use.

**Everyone can review.** If you speak the language of an open pull request, read it and
leave comments or suggestions — especially native speakers. Your review doesn't count
towards the two approvals, but reviewers read it, and it's often what catches a wrong
word.

English (`messages/en.arb`) is written by Bringin. Please don't change it in a translation
pull request; open an issue if an English string is unclear or wrong.
