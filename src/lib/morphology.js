// Conservative Danish morphology fallback
// Only accepts a candidate lemma if it exists in the main vocab index.
(function() {

  // Ordered suffix stripping rules: [suffix, replacement]
  // More specific rules first.
  const NOUN_RULES = [
    // Definite plural
    ['ernes', ''],    // kommunernes -> kommune
    ['ernes', 'e'],   // medarbejdernes -> medarbejder
    ['rnes', ''],     // bidrernes -> bidrer (unusual)
    ['nes', ''],      // kommunenes -> kommune
    // Indefinite plural
    ['erne', ''],     // kommunerne -> kommune
    ['erne', 'e'],    // medarbejderne -> medarbejder
    ['rne', ''],
    ['ene', ''],      // bøgerne -> bog (with vowel alternation - handled separately)
    ['ene', 'e'],
    ['ere', 'er'],    // medarbejdere -> medarbejder
    ['ere', ''],
    ['ene', ''],
    // Genitive
    ['ernes', 'er'],
    ['ens', ''],      // kommunens -> kommune
    ['ens', 'e'],
    ['rs', ''],
    // Definite singular
    ['ren', ''],
    ['nen', ''],
    ['ten', 't'],     // barnet -> barn
    ['det', ''],
    ['den', ''],
    ['en', ''],       // kommunen -> kommune
    ['et', ''],       // arbejdet -> arbejde
    // Indefinite plural
    ['er', ''],       // kommuner -> kommune
    ['er', 'e'],
    ['e', ''],        // biler -> bil (strip -e)
    ['r', ''],
    ['s', ''],        // genitiv -s
  ];

  const ADJ_RULES = [
    ['estes', ''],
    ['este', ''],
    ['eres', ''],
    ['ere', ''],
    ['este', 'e'],
    ['ernes', 'en'],
    ['enes', 'en'],
    ['enes', ''],
    ['iges', 'ig'],
    ['ige', 'ig'],    // psykiske -> psykisk
    ['ige', ''],
    ['igt', 'ig'],    // alvorligt -> alvorlig
    ['igt', ''],
    ['ste', ''],
    ['re', ''],
    ['es', ''],
    ['t', ''],        // adjective neuter: stort -> stor
  ];

  const VERB_RULES = [
    // Passive/passive infinitive
    ['edes', 'e'],
    ['edes', ''],
    ['es', 'e'],      // beskrives -> beskrive
    ['es', ''],       // handles -> handle
    ['tes', 'te'],
    // Past tense
    ['edes', 'e'],
    ['ede', 'e'],
    ['ede', ''],
    ['te', ''],
    ['de', ''],
    // Present tense
    ['er', 'e'],      // arbejder -> arbejde
    ['er', ''],
    ['r', 'e'],
    ['r', ''],
    // Imperative/infinitive
    ['e', ''],
  ];

  function tryRules(surface, rules, vocabIndex) {
    const lower = surface.toLowerCase();
    for (const [suffix, replacement] of rules) {
      if (lower.endsWith(suffix) && lower.length - suffix.length + replacement.length >= 2) {
        const stem = lower.slice(0, lower.length - suffix.length) + replacement;
        if (stem.length >= 2 && vocabIndex[stem]) {
          return stem;
        }
      }
    }
    return null;
  }

  function danishMorphFallback(surface, vocabIndex) {
    if (!vocabIndex) return null;
    const lower = surface.toLowerCase();

    // Direct hit
    if (vocabIndex[lower]) return lower;

    // Try noun rules
    const nounLemma = tryRules(lower, NOUN_RULES, vocabIndex);
    if (nounLemma) return nounLemma;

    // Try adjective rules
    const adjLemma = tryRules(lower, ADJ_RULES, vocabIndex);
    if (adjLemma) return adjLemma;

    // Try verb rules
    const verbLemma = tryRules(lower, VERB_RULES, vocabIndex);
    if (verbLemma) return verbLemma;

    // Compound word: try splitting at natural boundaries
    // e.g. arbejdspresset -> arbejdspres + -set (strip -et -> arbejdspres check)
    const compoundLemma = tryCompound(lower, vocabIndex);
    if (compoundLemma) return compoundLemma;

    return null;
  }

  function tryCompound(lower, vocabIndex) {
    // Try stripping common compound suffixes and check if core is in vocab
    const compoundSuffixes = ['s', 'e', 'er', 'en', 'et', 'ede', 'ens', 'ernes'];
    for (const suf of compoundSuffixes) {
      if (lower.endsWith(suf)) {
        const stem = lower.slice(0, lower.length - suf.length);
        if (stem.length >= 3 && vocabIndex[stem]) return stem;
      }
    }
    return null;
  }

  window.DVRMorphology = { danishMorphFallback };
})();
