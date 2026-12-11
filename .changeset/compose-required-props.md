---
"mountly-vite-plugin": minor
"mountly-compose": minor
---

Composed pages are checked for required attributes.

- `mountly-vite-plugin`: `custom-elements.json` marks an attribute `required` when its prop has no `?`.
- `mountly-compose`: `validate` and `render` reject a widget without a required attribute, `prompt()` and `jsonSchema()` tell the model about it, and `repair` removes such a widget. This applies once a team rebuilds with the new plugin.
