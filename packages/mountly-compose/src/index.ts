/**
 * Teams' custom elements as a json-render catalog.
 *
 * The catalog is not written by hand: it is read from each team's
 * `custom-elements.json`, which the mountly embed build emits with the
 * component's JSDoc and its props' types as written. json-render owns the spec,
 * state, actions and rendering; this package supplies the components, and loads
 * each team's code the first time one of its tags appears.
 *
 * `mountly-compose/react` renders. `mountly-compose/browser` is both in one
 * file, for a page without a bundler.
 */
export {
  type ActionDefinition,
  type Actions,
  type Catalog,
  type CatalogAttribute,
  type CatalogElement,
  type CatalogEvent,
  type CatalogOptions,
  type ComponentDefinition,
  type LoadCatalogOptions,
  type Registry,
  type Spec,
  type TakenAction,
  type TurnOptions,
  type WidgetEvent,
  componentDefinitions,
  createCatalog,
  DEFAULT_LAYOUT,
  elementsFromCem,
  loadCatalog,
  typesIn,
} from "./catalog.js";
