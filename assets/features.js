// Shared feature flags for the static site and Netlify functions.
// Set MOT_LOOKUP_ENABLED to true when DVSA MOT History API access is restored.
const Features = (() => {
  const MOT_LOOKUP_ENABLED = false;
  return { MOT_LOOKUP_ENABLED };
})();
if (typeof module !== 'undefined') module.exports = Features;
