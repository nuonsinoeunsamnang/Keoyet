"""Offline checks of the evidence rules, with an invented register and invented shops."""
import unittest

import places
import registry


def entry(id, name, house="", road="", phone="", email="", people=()):
    return {"_id": id, "single_id": id, "name_en": name, "name_kh": "", "status": "APPROVED",
            "address": {"house_number": house, "street_number": road},
            "contact": {"phone": phone, "email": email, "address": ""},
            "directors": [{"last_name_en": p.split()[0], "first_name_en": p.split()[1]} for p in people]}


REGISTER = [
    entry("00000001", "GOLDEN FAMILY CO., LTD.", "លេខ ១១៦ E0", "ផ្លូវលេខ ១៨២", people=["Sok Dararith", "Chan Sopheary"]),
    entry("00000002", "CAM BRIGHTFLAME CO., LTD.", "9", "7", "092 000 111", "info@cambrightflame.com"),
    entry("00000003", "RIVERTOWN TRADING CO., LTD.", phone="012 345 678"),
    entry("00000004", "LOTUSPAINT CO., LTD.", people=["Lotus Paint"], email="dept.br@moc.gov.kh"),
]


class Match(unittest.TestCase):
    def setUp(self):
        self.pages, self.shops = [], []
        real = registry.ask_register
        self.addCleanup(setattr, registry, "ask_register", real)

        def ask(client, path, body=None, wait=0):
            if path != "entity":
                return next(e for e in REGISTER if e["_id"] == path)
            text = body["txt_search"].lower()
            hits = REGISTER if body["main_business_activity"] else [
                e for e in REGISTER if e["name_en"].lower().startswith(text) or e["single_id"] == text]
            return {"companies": hits, "pagination": {"total": len(hits)}}
        registry.ask_register = ask

    def match(self, name, listings=lambda shop: [], **shop):
        def find(client, q):
            return self.shops if q["kind"] == "shops" else self.pages
        return registry.match(None, find, {"names": [name], **shop}, listings)

    def test_parent_company_with_another_name(self):
        self.pages = [{"title": "Speedy Wheels Bicycle Shop", "link": "https://example.org/a",
                       "snippet": "Founders Dararith Sok and Chan Sopheary of Speedy Wheels"}]
        r = self.match("Speedy Wheels Bicycle Shop", addresses=["No. 116-118Eo, St. 182"], trades=["47634"])
        self.assertEqual((r["status"], r["name"]), ("confirmed", "GOLDEN FAMILY CO., LTD."))
        self.assertEqual(r["same"], {"address": 2, "owner": 2})

    def test_address_found_late_still_finds_the_neighbour(self):
        self.shops = [{"title": "Speedy Wheels", "phone": "", "address": "No. 116, Street 182, Phnom Penh"}]
        r = self.match("Speedy Wheels", trades=["47634"])
        self.assertEqual((r["status"], r["name"]), ("likely", "GOLDEN FAMILY CO., LTD."))

    def test_shared_address_alone_is_not_enough(self):
        r = self.match("Speedy Wheels", addresses=["No. 116, St. 182"], trades=["47634"])
        self.assertEqual((r["status"], r["points"]), ("likely", 2))

    def test_a_rival_with_a_longer_name_does_not_lend_its_contacts(self):
        self.shops = [{"title": "CAM BRIGHTFLAME Co., Ltd", "phone": "+855 92 000 111", "address": "9 St. 7",
                       "website": "https://cambrightflame.com"}]
        self.pages = [{"title": "Cam Brightflame", "snippet": "092 000 111 info@cambrightflame.com",
                       "link": "https://cambrightflame.com"}]
        r = self.match("Brightflame Cambodia", mentions=["Cam Brightflame"])
        self.assertNotEqual(r["status"], "confirmed")

    def test_name_and_phone(self):
        r = self.match("Rivertown", phones=["+855 12 345 678"])
        self.assertEqual((r["status"], r["same"]), ("confirmed", {"phone": 2, "name": 1}))

    def test_phone_registered_with_both_country_code_and_zero(self):
        self.assertEqual(registry.phones("+855 012345678"), registry.phones("012 345 678"))

    def test_phone_and_email_alone_may_be_an_accountant(self):
        r = self.match("Quick Ledger", phones=["092 000 111"], emails=["info@cambrightflame.com"],
                       mentions=["Cam Brightflame"])
        self.assertEqual((r["status"], r["same"]), ("likely", {"phone": 2, "email": 2}))

    def test_legal_name_in_brackets(self):
        r = self.match("RT Shop (Rivertown Trading)", phones=["012 345 678"])
        self.assertEqual((r["status"], r["name"]), ("confirmed", "RIVERTOWN TRADING CO., LTD."))

    def test_free_list_settles_it_without_google(self):
        rows = [{"title": "Rivertown", "phone": "+85512345678", "email": "", "address": ""}]
        r = self.match("Rivertown", listings=lambda shop: rows)
        self.assertEqual((r["status"], r["searches"]), ("confirmed", 0))

    def test_free_list_can_hold_the_legal_name(self):
        rows = [{"title": "RT Shop (Rivertown Trading)", "phone": "+85512345678"}]
        r = self.match("RT", phones=["012 345 678"], listings=lambda shop: rows)
        self.assertEqual((r["status"], r["name"]), ("confirmed", "RIVERTOWN TRADING CO., LTD."))

    def test_free_list_leaves_out_shops_that_only_share_a_name(self):
        def row(phone, email=""):
            return {"title": "Rivertown", "phone": phone, "email": email, "address": ""}
        both = [row("+85512345678"), row("+85599999999")]
        real = places.rows
        self.addCleanup(setattr, places, "rows", real)
        places.rows = lambda: both
        shop = {"names": ["Rivertown"], "phones": set(), "emails": set(), "addresses": []}
        self.assertEqual(places.listings(shop), [])
        self.assertEqual(places.listings(shop | {"phones": {"99999999"}}), both[1:])

    def test_free_list_finds_every_spelling_of_a_khmer_word(self):
        titles = ["សិប្បកម្មអុីណុក", "លក់អ៉ីណុក", "ដែកអ៊ីណុក", "ហាងកាហ្វេ"]
        real = places.rows
        self.addCleanup(setattr, places, "rows", real)
        places.rows = lambda: [{"title": t, "category": "", "phone": str(n), "confidence": "0.5"}
                               for n, t in enumerate(titles)]
        self.assertEqual(places.search(["អ៊ីណុក"])["total"], 3)

    def test_owner_named_shop_and_ministry_email_prove_nothing_more(self):
        self.pages = [{"title": "Lotus Paint", "link": "https://example.org/b", "snippet": "Lotus Paint"}]
        r = self.match("Lotus Paint", emails=["dept.br@moc.gov.kh"])
        self.assertEqual((r["status"], r["same"]), ("likely", {"name": 1}))

    def test_one_page_naming_both_is_only_a_lead(self):
        self.pages = [{"title": "News", "link": "https://example.org/c",
                       "snippet": "Skyhouse is run by Rivertown Trading Co., Ltd"}]
        r = self.match("Skyhouse")
        self.assertEqual((r["status"], r["name"]), ("not found", "RIVERTOWN TRADING CO., LTD."))

    def test_makers_are_found_by_trade_and_word_without_naming_people(self):
        r = registry.makers(None, {"trades": ["25111"], "words": ["Rivertown"]})
        self.assertEqual((r["total"], r["companies"][0]["phones"]), (1, ["012345678"]))
        self.assertNotIn("directors", r["companies"][0])

    def test_no_answer_is_reported(self):
        def broken(*a, **k):
            raise OSError()
        registry.ask_register = broken
        r = self.match("Rivertown")
        self.assertEqual(r["status"], "not found")
        self.assertTrue(r["gaps"])


if __name__ == "__main__":
    unittest.main()
