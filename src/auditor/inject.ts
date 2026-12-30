import {
  collectLinks,
  collectSelector,
  inspectActiveFocus,
  isVisible,
  runAssetChecks,
  runLayoutChecks,
  runOcclusionChecks,
  runPlaceholderChecks,
  runSeoSnapshot,
} from "./browser-checks.js";

export const BROWSER_CHECKS_SCRIPT = `
var __name = (target) => target;
${collectSelector.toString()}
${isVisible.toString()}
${runLayoutChecks.toString()}
${runOcclusionChecks.toString()}
${runPlaceholderChecks.toString()}
${runAssetChecks.toString()}
${runSeoSnapshot.toString()}
${collectLinks.toString()}
${inspectActiveFocus.toString()}
window.__handoffproof = {
  collectSelector,
  isVisible,
  runLayoutChecks,
  runOcclusionChecks,
  runPlaceholderChecks,
  runAssetChecks,
  runSeoSnapshot,
  collectLinks,
  inspectActiveFocus
};
`;

declare global {
  interface Window {
    __handoffproof: {
      collectSelector: typeof collectSelector;
      isVisible: typeof isVisible;
      runLayoutChecks: typeof runLayoutChecks;
      runOcclusionChecks: typeof runOcclusionChecks;
      runPlaceholderChecks: typeof runPlaceholderChecks;
      runAssetChecks: typeof runAssetChecks;
      runSeoSnapshot: typeof runSeoSnapshot;
      collectLinks: typeof collectLinks;
      inspectActiveFocus: typeof inspectActiveFocus;
    };
  }
}
