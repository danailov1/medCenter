import { initServicesController } from "./controller.js";

export async function initServicesFeature({ listRoot, filtersRoot }) {
  await initServicesController(listRoot, filtersRoot);
}
