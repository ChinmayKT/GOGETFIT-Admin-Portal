import { configure } from "@testing-library/react";

/**
 * Test-wide settings. Deliberately does NOT pin process.env.TZ: the portal
 * must render IST whatever the browser's zone, so the suite has to pass under
 * any TZ (`npm run test:tz` runs it under IST, UTC and New York).
 *
 * Searches in the portal are debounced (250-300 ms) before they fetch, so a
 * findBy* query waits for debounce + fetch + render. The library's 1 s default
 * leaves little headroom on a loaded machine (several suites in parallel, CI),
 * which made e.g. MultiMemberEnrollment's `radio /Chinmay Test/` lookups flaky.
 */
configure({ asyncUtilTimeout: 4000 });
