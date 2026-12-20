"""Unit tests for i18n/rename.py (carrying translations over reworded Hebrew)."""
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..', 'i18n'))
import rename  # noqa: E402


def dicts(old='עבודה', new=None):
    base = {old: 'Work', 'תרגול': 'Practice'}
    result = {'en': dict(base), 'ar': {old: 'عمل', 'תרגול': 'تدريب'}}
    if new:
        for dictionary in result.values():
            dictionary[new] = 'already there'
    return result


class SimilarityTest(unittest.TestCase):
    def test_added_words_stay_similar(self):
        self.assertGreaterEqual(rename.similarity('עבודה', 'עבודה ופרנסה'), 0.70)

    def test_punctuation_and_tags_do_not_matter(self):
        self.assertEqual(rename.similarity('<b>שלום</b>!', 'שלום'), 1.0)

    def test_unrelated_strings_are_not_similar(self):
        self.assertLess(rename.similarity('עבודה', 'משכנתא לדירה ראשונה'), 0.55)


class SuggestTest(unittest.TestCase):
    def test_rewording_is_ready_and_applies_to_every_dictionary(self):
        used = ['עבודה ופרנסה', 'תרגול']
        dictionaries = dicts()
        suggestions = rename.suggest(used, dictionaries)
        self.assertEqual(len(suggestions), 1)
        self.assertTrue(suggestions[0]['ready'], suggestions[0])
        self.assertEqual(rename.apply_suggestions(dictionaries, suggestions), 1)
        self.assertEqual(dictionaries['en'], {'עבודה ופרנסה': 'Work', 'תרגול': 'Practice'})
        self.assertEqual(dictionaries['ar']['עבודה ופרנסה'], 'عمل')
        # The renamed key keeps its original position in the dictionary.
        self.assertEqual(list(dictionaries['en']), ['עבודה ופרנסה', 'תרגול'])

    def test_changed_numbers_are_never_applied(self):
        old = 'נקודת זיכוי שווה 242 שקלים בחודש'
        new = 'נקודת זיכוי שווה 250 שקלים בחודש'
        dictionaries = dicts(old=old)
        suggestions = rename.suggest([new, 'תרגול'], dictionaries)
        self.assertEqual(len(suggestions), 1)
        self.assertFalse(suggestions[0]['ready'])
        self.assertIn('numbers changed', suggestions[0]['reasons'])
        self.assertEqual(rename.apply_suggestions(dictionaries, suggestions), 0)
        self.assertIn(old, dictionaries['en'])

    def test_changed_tags_are_never_applied(self):
        old = 'חשוב לדעת את זה'
        new = '<b>חשוב</b> לדעת את זה'
        suggestions = rename.suggest([new, 'תרגול'], dicts(old=old))
        self.assertFalse(suggestions[0]['ready'])
        self.assertIn('HTML tags changed', suggestions[0]['reasons'])

    def test_missing_translation_in_one_language_blocks_apply(self):
        dictionaries = dicts()
        del dictionaries['ar']['עבודה']
        suggestions = rename.suggest(['עבודה ופרנסה', 'תרגול'], dictionaries)
        self.assertFalse(suggestions[0]['ready'])
        self.assertTrue(any('ar' in reason for reason in suggestions[0]['reasons']))

    def test_brand_new_string_gets_no_suggestion(self):
        suggestions = rename.suggest(['נושא חדש לגמרי על חלל', 'תרגול'], dicts())
        self.assertEqual(suggestions, [])


class UsedStringsTest(unittest.TestCase):
    def test_extraction_matches_the_dictionaries_on_a_clean_tree(self):
        # On the committed tree every used string is translated and nothing is unused,
        # so the tool must report no work. This also guards the extraction in
        # rename.used_strings() against drifting from build.py.
        used = rename.used_strings()
        dictionaries = rename.load_dicts()
        self.assertGreater(len(used), 9000)
        self.assertEqual([key for key in used if key not in dictionaries['en']], [])
        self.assertEqual([key for key in dictionaries['en'] if key not in set(used)], [])


if __name__ == '__main__':
    unittest.main()
