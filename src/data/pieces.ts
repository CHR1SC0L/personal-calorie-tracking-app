/**
 * What one of something weighs in grams, for basics people count rather than weigh. Keyed by basics id.
 * Only published weights. Foods whose size varies too much (chicken breast, naan) or that get weighed (almonds) are left in grams.
 *
 * usda: USDA FoodData Central, SR Legacy (April 2018), household portions, public domain. For fruit, the size
 *   that fits the UK school food standards' typical weights (an apple, pear or peach is 100 to 150 g with its skin).
 * packs: the usual weight printed on UK packs, from Open Food Facts, December 2026.
 */
export const PIECES: Record<string, [name: string, grams: number]> = {}
const add = (name: string, grams: number, ...ids: string[]) => ids.forEach((id) => (PIECES[id] = [name, grams]))

// usda: a large US egg, without its shell
add('egg', 50, '12-937', '12-940', '12-943')
add('egg', 46, '12-944', '12-962')
add('egg', 61, '12-945') // scrambled, with its share of the milk
add('egg white', 33, '12-938', '12-941')
add('yolk', 17, '12-939', '12-942')
add('egg', 70, '12-920')
add('egg', 9, '12-815')
add('egg', 79, '12-816')

// usda: fruit and nuts, the part you eat
add('banana', 101, '14-318')
add('apple', 149, '14-319')
add('pear', 148, '14-321')
add('peach', 130, '14-299')
add('nectarine', 129, '14-380')
add('plum', 66, '14-372', '14-220', '14-224')
add('apricot', 35, '14-025')
add('kiwi', 69, '14-371')
add('orange', 131, '14-327')
add('avocado', 136, '14-386')
add('strawberry', 12, '14-324')
add('fig', 50, '14-091')
add('fig', 8.4, '14-092')
add('date', 24, '14-083')
add('date', 7.1, '14-394')
add('apricot', 7, '14-031')
add('prune', 9.5, '14-231')
add('nut', 5, '14-871')

// usda: vegetables
add('tomato', 91, '13-517')
add('tomato', 17, '13-519')
add('carrot', 61, '13-496')
add('onion', 110, '13-499')
add('pepper', 119, '13-318')
add('courgette', 196, '13-627')
add('stick', 40, '13-636')
add('mushroom', 18, '13-505')
add('clove', 3, '13-244')
add('leek', 89, '13-624')
add('sprout', 19, '13-177')
add('sprout', 21, '13-630')
add('spear', 16, '13-157')
add('spear', 15, '13-638')
add('cob', 77, '13-508')
add('potato', 299, '13-491', '13-494') // a jacket potato, 330 to 410 g raw in the school food standards
add('potato', 114, '13-672')

// packs: bread and bakery
add('slice', 36, '11-971', '11-972', '11-975', '11-1145', '11-979', '11-980', '11-1003', '11-981')
add('slice', 32, '11-1136', '11-1001', '11-1004', '11-982') // toast loses 12% (usda)
add('slice', 44, '11-947')
add('roll', 64, '11-983', '11-984', '11-1006', '11-986')
add('pitta', 60, '11-974')
add('wrap', 61, '11-925')
add('bagel', 85, '11-970')
add('crumpet', 55, '11-989')
add('muffin', 68, '11-541')
add('croissant', 52, '11-988')
add('bun', 65, '11-1084')
add('doughnut', 70, '11-849')
add('biscuit', 18.8, '11-773', '11-774')
add('biscuit', 14.7, '11-799')
add('biscuit', 16.7, '11-807')
add('cracker', 8, '11-820')

// packs: meat and fish, cooked unless it says raw
add('rasher', 20, '19-498', '19-500', '19-502', '19-645', '19-659', '19-647', '19-009', '19-660')
add('rasher', 30, '19-497')
add('rasher', 8, '19-018', '19-504')
add('sausage', 46, '19-489', '19-653', '19-509', '19-512', '19-654', '19-655')
add('sausage', 57, '19-510')
add('sausage', 54, '19-513', '19-661')
add('sausage', 67, '19-657')
add('sausage', 45, '15-658')
add('frankfurter', 35, '19-495')
add('slice', 20, '19-496')
add('fish finger', 28, '16-444', '16-445', '16-405', '16-371', '16-406')
