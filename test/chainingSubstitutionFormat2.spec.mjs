import assert from 'assert';
import { Font, Glyph, Path } from '../src/opentype.mjs';
import FeatureQuery from '../src/features/featureQuery.mjs';
import { ContextParams } from '../src/tokenizer.mjs';

/**
 * Build a minimal font with a GSUB Chaining Context Substitution Format 2
 * (type 6, format 2 - class-based glyph contexts) table to exercise
 * chainingSubstitutionFormat2.
 *
 * Glyph layout:
 *   0: .notdef
 *   1: A  (unicode 0x41)
 *   2: B  (unicode 0x42)
 *   3: a  (unicode 0x61)
 *   4: b  (unicode 0x62)
 *   5: c  (unicode 0x63)
 *   6: x  (unicode 0x78)
 *   7: a.alt
 *   8: b.alt
 *   9: c.alt
 *
 * Class definitions:
 *   backtrackClassDef (format 1): A → 1, B → 2
 *   inputClassDef     (format 2): a, b → 1; c → 2
 *   lookaheadClassDef (format 2): x → 1
 *
 * GSUB structure:
 *   Lookup 0: single substitution (type 1, format 2): a → a.alt, b → b.alt
 *   Lookup 1: single substitution (type 1, format 1): c → c.alt
 *   Lookup 2: chaining context substitution (type 6, format 2):
 *       coverage: [a, b]
 *       chainClassSet[1] (first input glyph of class 1):
 *         rule 0: backtrack [1, 2] (A immediately before, B before that)
 *                 → lookup 0 at sequenceIndex 0
 *         rule 1: input [2] (followed by c), lookahead [1] (then x)
 *                 → lookup 1 at sequenceIndex 1
 *
 * Feature 'ccmp' (script 'DFLT') references lookup 2, so the lookup is also
 * applied by font.stringToGlyphs().
 */
function buildChainingSubst2Font() {
    const glyphs = [
        new Glyph({ name: '.notdef', advanceWidth: 500, path: new Path() }),
        new Glyph({ name: 'A', unicode: 0x41, advanceWidth: 500, path: new Path() }),
        new Glyph({ name: 'B', unicode: 0x42, advanceWidth: 500, path: new Path() }),
        new Glyph({ name: 'a', unicode: 0x61, advanceWidth: 500, path: new Path() }),
        new Glyph({ name: 'b', unicode: 0x62, advanceWidth: 500, path: new Path() }),
        new Glyph({ name: 'c', unicode: 0x63, advanceWidth: 500, path: new Path() }),
        new Glyph({ name: 'x', unicode: 0x78, advanceWidth: 500, path: new Path() }),
        new Glyph({ name: 'a.alt', advanceWidth: 500, path: new Path() }),
        new Glyph({ name: 'b.alt', advanceWidth: 500, path: new Path() }),
        new Glyph({ name: 'c.alt', advanceWidth: 500, path: new Path() }),
    ];

    const font = new Font({
        familyName: 'ChainingSubst2Test',
        styleName: 'Regular',
        unitsPerEm: 1000,
        ascender: 800,
        descender: -200,
        glyphs: glyphs,
    });

    font.tables.gsub = {
        version: 1,
        scripts: [{
            tag: 'DFLT',
            script: {
                defaultLangSys: {
                    reserved: 0,
                    reqFeatureIndex: 0xffff,
                    featureIndexes: [0],
                },
                langSysRecords: [],
            },
        }],
        features: [{
            tag: 'ccmp',
            feature: { params: 0, lookupListIndexes: [2] },
        }],
        lookups: [
            // Lookup 0: single substitution a(3) → a.alt(7), b(4) → b.alt(8)
            {
                lookupType: 1,
                lookupFlag: 0,
                subtables: [{
                    substFormat: 2,
                    coverage: { format: 1, glyphs: [3, 4] },
                    substitute: [7, 8],
                }],
            },
            // Lookup 1: single substitution c(5) → c.alt(9)
            {
                lookupType: 1,
                lookupFlag: 0,
                subtables: [{
                    substFormat: 1,
                    coverage: { format: 1, glyphs: [5] },
                    deltaGlyphId: 4,
                }],
            },
            // Lookup 2: chaining context substitution format 2
            {
                lookupType: 6,
                lookupFlag: 0,
                subtables: [{
                    substFormat: 2,
                    coverage: { format: 1, glyphs: [3, 4] },
                    backtrackClassDef: { format: 1, startGlyph: 1, classes: [1, 2] },
                    inputClassDef: {
                        format: 2,
                        ranges: [
                            { start: 3, end: 4, classId: 1 },
                            { start: 5, end: 5, classId: 2 },
                        ],
                    },
                    lookaheadClassDef: {
                        format: 2,
                        ranges: [{ start: 6, end: 6, classId: 1 }],
                    },
                    chainClassSet: [
                        undefined,
                        [
                            {
                                backtrack: [1, 2],
                                input: [],
                                lookahead: [],
                                lookupRecords: [{ sequenceIndex: 0, lookupListIndex: 0 }],
                            },
                            {
                                backtrack: [],
                                input: [2],
                                lookahead: [1],
                                lookupRecords: [{ sequenceIndex: 1, lookupListIndex: 1 }],
                            },
                        ],
                    ],
                }],
            },
        ],
    };

    return font;
}

describe('chainingSubstitutionFormat2', function () {
    let font;
    let query;
    let lookup;

    beforeEach(function () {
        font = buildChainingSubst2Font();
        query = new FeatureQuery(font);
        const feature = query.getFeature({ tag: 'ccmp', script: 'DFLT' });
        const featureLookups = query.getFeatureLookups(feature);
        const lookupSubtables = query.getLookupSubtables(featureLookups[0]);
        lookup = query.getLookupMethod(featureLookups[0], lookupSubtables[0]);
    });

    it('should be dispatched as substitution type 62', function () {
        const feature = query.getFeature({ tag: 'ccmp', script: 'DFLT' });
        const featureLookups = query.getFeatureLookups(feature);
        const lookupSubtables = query.getLookupSubtables(featureLookups[0]);
        assert.equal(query.getSubstitutionType(featureLookups[0], lookupSubtables[0]), '62');
    });

    it('should match backtrack classes in reverse logical order', function () {
        // B A a → B A a.alt
        assert.deepEqual(lookup(new ContextParams([2, 1, 3], 2)), [7]);
        // B A b → B A b.alt (a and b share input class 1)
        assert.deepEqual(lookup(new ContextParams([2, 1, 4], 2)), [8]);
        // A B a: backtrack in the wrong order
        assert.deepEqual(lookup(new ContextParams([1, 2, 3], 2)), []);
        // A a: backtrack too short
        assert.deepEqual(lookup(new ContextParams([1, 3], 1)), []);
    });

    it('should match input and lookahead classes and substitute at sequenceIndex', function () {
        // a c x → a c.alt x: only the glyph at sequenceIndex 1 changes, and
        // the result lines up with the input sequence positions
        assert.deepEqual(lookup(new ContextParams([3, 5, 6], 0)), [3, 9]);
        // b c x → b c.alt x
        assert.deepEqual(lookup(new ContextParams([4, 5, 6], 0)), [4, 9]);
    });

    it('should return empty array when the context does not match', function () {
        // a c: lookahead missing
        assert.deepEqual(lookup(new ContextParams([3, 5], 0)), []);
        // a a x: second input glyph has the wrong class
        assert.deepEqual(lookup(new ContextParams([3, 3, 6], 0)), []);
        // a c c: lookahead glyph has the wrong class
        assert.deepEqual(lookup(new ContextParams([3, 5, 5], 0)), []);
        // c c x: first glyph is not in the coverage table
        assert.deepEqual(lookup(new ContextParams([5, 5, 6], 0)), []);
    });

    it('should be applied by font.stringToGlyphs through the ccmp feature', function () {
        const names = text => font.stringToGlyphs(text).map(glyph => glyph.name);
        assert.deepEqual(names('BAa'), ['B', 'A', 'a.alt']);
        assert.deepEqual(names('acx'), ['a', 'c.alt', 'x']);
        assert.deepEqual(names('ABa'), ['A', 'B', 'a']);
        assert.deepEqual(names('acc'), ['a', 'c', 'c']);
    });
});
