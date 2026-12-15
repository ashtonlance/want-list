import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { tcgImage } from "~/lib/images";
import { CardImage, HeroImage } from "./CardImage";

afterEach(cleanup);

it("recovers the same printing, stops after all known formats fail and retries on reconnect", () => {
  const view = render(<CardImage name="Pikachu" src={tcgImage(42)} alt="card" />);
  const image = () => view.getByAltText("card");
  fireEvent.error(image());
  expect(image().getAttribute("src")).toBe(tcgImage(42, true));
  fireEvent.error(image());
  expect(image().getAttribute("src")).toContain("/42_200w.jpg");
  fireEvent.error(image());
  expect(image().getAttribute("src")).toContain("/42.jpg");
  fireEvent.error(image());
  expect(image().getAttribute("src")).toBe(tcgImage(42) + "?image-retry=1");
  fireEvent.error(image());
  expect(view.queryByAltText("card")).toBeNull();
  expect(view.getByText("Pikachu")).toBeTruthy();
  fireEvent(window, new Event("online"));
  expect(image().getAttribute("src")).toBe(tcgImage(42));
});

it("uses the high-resolution TCGdex image when the detail thumbnail fails", () => {
  const url = "https://assets.tcgdex.net/en/sv/sv01/001/";
  const view = render(<HeroImage src={url + "low.webp"} name="Sprigatito" />);
  const image = view.getByAltText("Sprigatito card");
  fireEvent.error(image);
  expect(view.getByAltText("Sprigatito card").getAttribute("src")).toBe(url + "high.webp");
  fireEvent.load(view.getByAltText("Sprigatito card"));
  expect(view.getByAltText("Sprigatito card").classList.contains("ready")).toBe(true);
});

it("does not guess an alternate for a custom photo or carry an error to another card", () => {
  const view = render(<CardImage src="https://example.org/photo.jpg" name="A" alt="photo" />);
  fireEvent.error(view.getByAltText("photo"));
  expect(view.getByText("A")).toBeTruthy();
  view.rerender(<CardImage src={tcgImage(11)} name="B" alt="photo" />);
  expect(view.getByAltText("photo").getAttribute("src")).toBe(tcgImage(11));
});

it("labels base artwork when a White Flare Master Ball photo has no working size", () => {
  const view = render(<CardImage name="Vullaby (Master Ball Pattern)" src={tcgImage(642681)} alt="card" />);
  for (let i = 0; i < 5; i++) fireEvent.error(view.getByAltText("card"));
  expect(view.getByAltText("card").getAttribute("src")).toBe(tcgImage(642512));
  expect(view.getByText("Base art").getAttribute("title")).toBe("Exact version not shown");
});

it.each([
  [676876, 675841],
  [676905, 675878],
  [676907, 675881],
  [676908, 675883],
  [676909, 675884],
  [676912, 675889],
  [676921, 675900],
  [637100, 636364],
  [676949, 675935],
  [676965, 675956],
  [677001, 675824],
  [677069, 675909],
  [485083, 263857],
  [637454, 263859],
  [637532, 272388],
  [179435, 179429],
  [198364, 198360],
  [96484, 96390],
  [199321, 199330],
  [607999, 475428],
  [152839, 126938],
  [98170, 84881],
  [272298, 274359],
  [680245, 285254],
  [607368, 285257],
  [637299, 636622],
  [630284, 588800],
  [630157, 567350],
  [692383, 566918],
  [477605, 84424],
  [479771, 84425],
  [479965, 90013],
  [480013, 83991],
  [480704, 86436],
  [480930, 87658],
  [484974, 234268],
  [484975, 234267],
  [484976, 208355],
  [484977, 241696],
  [484978, 208353],
  [484979, 241694],
  [484980, 234172],
  [484981, 234168],
  [484982, 263741],
  [484983, 246705],
  [484984, 234147],
  [484989, 263855],
  [484992, 234145],
  [484993, 213272],
  [484994, 208489],
  [485001, 272398],
  [485002, 208500],
  [485005, 234143],
  [485008, 272240],
  [485010, 272239],
  [485012, 208355],
  [485013, 208353],
  [485014, 241694],
  [485015, 241701],
  [485016, 241698],
  [485018, 263741],
  [485023, 263855],
  [485029, 241851],
  [485030, 213280],
  [485031, 208489],
  [485035, 213259],
  [485036, 263857],
  [485037, 213272],
  [485039, 253091],
  [485044, 257279],
  [485045, 257275],
  [485046, 250305],
  [485047, 250304],
  [485048, 272285],
  [485049, 263846],
  [485050, 263845],
  [485051, 219406],
  [485052, 263740],
  [485053, 246857],
  [485054, 257307],
  [485057, 213282],
  [485058, 263855],
  [485062, 241851],
  [485065, 208489],
  [485066, 208516],
  [485067, 253275],
  [485068, 253274],
  [485069, 253333],
  [485070, 253308],
  [485071, 246857],
  [485072, 253127],
  [485073, 257307],
  [485074, 263855],
  [485076, 219285],
  [485077, 253091],
  [485078, 253100],
  [485079, 253111],
  [485081, 223064],
  [485085, 208516],
  [485086, 241828],
  [541766, 451396],
  [541767, 450289],
  [541768, 450294],
  [541769, 263740],
  [541770, 284068],
  [541772, 246857],
  [541773, 451645],
  [541774, 276980],
  [541775, 272377],
  [541783, 497557],
  [541791, 263859],
  [541792, 241851],
  [541793, 451801],
  [541795, 263870],
  [541797, 534446],
  [541799, 257307],
  [541801, 497563],
  [541802, 284108],
  [541803, 497567],
  [541804, 451817],
  [541809, 253275],
  [541810, 253274],
  [541811, 253333],
  [541812, 253308],
  [541813, 253158],
  [541814, 253127],
  [541815, 257307],
  [541818, 497557],
  [541819, 253110],
  [541820, 284093],
  [541821, 246769],
  [541822, 241851],
  [541823, 253091],
  [541824, 253100],
  [541825, 253111],
  [541826, 263870],
  [542035, 451804],
  [542036, 263857],
  [542037, 284094],
  [542038, 534446],
  [542039, 272406],
  [542040, 284084],
  [542041, 234117],
  [542042, 488088],
  [542043, 487951],
  [542044, 241722],
  [542045, 451722],
  [542046, 241721],
  [542047, 272261],
  [542048, 451721],
  [542050, 263741],
  [542051, 250309],
  [542052, 272246],
  [542055, 497565],
  [542056, 497557],
  [542060, 263859],
  [542061, 253091],
  [542064, 263870],
  [542065, 241835],
  [542066, 107267],
  [542067, 451804],
  [542068, 284094],
  [542069, 488088],
  [542071, 283946],
  [542072, 283924],
  [542073, 247298],
  [542074, 250298],
  [542075, 263741],
  [542076, 272246],
  [542077, 263754],
  [542081, 284085],
  [542082, 241844],
  [542083, 276996],
  [542084, 253091],
  [542085, 234117],
  [542086, 282257],
  [542087, 272406],
  [542088, 488087],
  [542090, 451804],
  [542091, 284094],
  [542092, 241828],
  [542093, 272398],
  [542094, 488088],
  [557125, 107267],
  [637455, 451801],
  [637465, 497563],
  [682917, 263740],
  [696117, 497548],
  [637513, 542853],
  [637514, 542822],
  [637515, 542841],
  [637516, 542662],
  [637517, 542651],
  [637518, 542674],
  [637519, 542674],
  [637520, 542677],
  [637521, 542674],
  [637522, 542664],
  [637523, 560348],
  [637524, 560372],
  [637525, 560348],
  [637526, 560358],
  [637527, 560348],
  [637528, 560368],
  [637529, 272246],
  [637530, 272391],
  [637531, 272398],
  [637533, 272407],
  [637534, 272246],
  [637535, 272406],
  [637536, 272388],
  [637537, 272392],
  [637538, 523851],
  [637540, 523841],
  [637541, 523844],
  [637542, 523706],
  [637543, 523666],
  [637544, 523861],
  [637545, 523844],
  [637546, 523860],
  [637548, 497562],
  [637549, 497560],
  [637550, 497590],
  [637551, 497557],
  [637553, 497562],
  [637554, 497560],
  [637555, 497590],
  [637559, 497557],
  [637560, 488087],
  [637561, 488092],
  [637563, 488074],
  [637564, 488007],
  [637565, 475423],
  [637567, 488087],
  [637568, 488078],
  [637569, 488102],
  [637570, 475420],
  [637571, 475423],
  [637572, 488075],
  [637573, 488087],
  [637575, 488081],
  [637576, 488089],
  [637577, 488092],
  [637578, 488073],
  [637579, 488093],
  [637580, 550207],
  [637581, 550069],
  [637582, 550174],
  [637583, 550185],
  [637584, 550121],
  [637585, 451788],
  [637586, 451395],
  [637587, 451804],
  [637588, 284059],
  [637590, 284094],
  [637591, 284093],
  [637592, 516566],
  [637593, 516566],
  [637594, 516723],
  [637595, 509788],
  [637596, 509778],
  [637597, 509778],
  [637598, 263740],
  [637599, 263754],
  [637600, 257307],
  [637601, 257307],
  [637602, 276996],
  [637603, 276954],
  [641172, 475423],
  [641173, 542674],
  [642092, 451395],
  [642093, 550121],
  [642094, 542853],
  [642095, 475420],
  [647063, 523844],
  [647064, 488088],
  [534467, 90260],
  [534491, 87751],
  [690647, 83763],
  [514538, 89721],
  [492140, 91234],
  [497147, 117886],
  [152816, 126872],
  [152830, 126979],
  [152831, 131027],
  [152832, 126981],
  [152833, 131028],
  [152836, 126978],
  [152837, 152838],
  [152840, 126992],
  [152841, 126992],
  [152842, 126992],
  [152843, 126992],
  [152846, 126991],
  [152847, 126991],
  [152848, 126980],
  [152849, 126986],
  [152862, 126983],
  [152863, 126926],
  [152864, 126925],
  [152865, 126969],
  [152869, 152608],
  [152870, 126999],
  [152871, 126884],
  [152872, 152873],
  [152874, 126984],
  [152877, 126924],
  [151706, 151702],
  [151707, 151703],
  [151708, 151701],
  [179432, 179429],
  [198361, 198360],
  [198362, 198360],
  [198363, 198360],
  [198365, 198360],
  [198366, 198360],
  [198367, 198360],
  [199331, 175064],
  [199332, 175064],
  [199333, 175064],
  [199334, 175064],
  [199335, 175064],
  [199336, 175064],
  [542053, 250313],
  [130327, 126891],
  [131361, 88243],
  [131362, 89709],
  [173065, 170818],
  [196720, 195041],
  [196722, 195214],
  [282144, 131001],
  [527882, 451804],
  [546428, 487860],
  [551683, 550155],
  [551685, 550097],
  [551686, 550139],
  [552442, 550140],
  [594318, 130971],
  [657454, 654349],
  [657455, 654403],
  [664005, 662244],
  [664006, 662159],
])("labels verified base art for public product %i after all exact URLs fail", (product, base) => {
  const view = render(<CardImage name="Parallel card" src={tcgImage(product)} alt="card" />);
  expect(view.queryByText("Base art")).toBeNull();
  for (let i = 0; i < 5; i++) fireEvent.error(view.getByAltText("card"));
  expect(view.getByAltText("card").getAttribute("src")).toBe(tcgImage(base));
  expect(view.getByText("Base art").getAttribute("title")).toBe("Exact version not shown");
});

it("tries exact alternate-provider art before showing a labeled base printing", () => {
  const alternate = "https://assets.tcgdex.net/en/sv/test/001/low.webp";
  const view = render(
    <CardImage name="Vullaby" src={tcgImage(642681)} alternateSrc={alternate} alt="card" />,
  );
  for (let i = 0; i < 5; i++) fireEvent.error(view.getByAltText("card"));
  expect(view.getByAltText("card").getAttribute("src")).toBe(alternate);
  expect(view.queryByText("Base art")).toBeNull();
});

it("uses four exact Morpeko pieces in artwork order only after the combined scan fails", () => {
  const view = render(<CardImage name="Morpeko V-UNION" src={tcgImage(495215)} alt="card" />);
  expect(view.queryByRole("img", { name: "Morpeko V-UNION, four individual cards" })).toBeNull();
  for (let i = 0; i < 5; i++) fireEvent.error(view.getByAltText("card"));
  const bundle = view.getByRole("img", { name: "Morpeko V-UNION, four individual cards" });
  const pieces = [...bundle.querySelectorAll("img")];
  expect(pieces.map((node) => node.getAttribute("src"))).toEqual(
    [477065, 477066, 477067, 477068].map((id) => tcgImage(id)),
  );
  const first = pieces[0];
  if (!first) throw new Error("Expected the first bundle piece");
  fireEvent.error(first);
  expect(bundle.querySelector("img")?.getAttribute("src")).toBe(tcgImage(477065, true));
  expect(view.queryByText("Base art")).toBeNull();
  view.rerender(<CardImage name="Morpeko piece" src={tcgImage(477065)} alt="card" />);
  expect(view.getByAltText("card").getAttribute("src")).toBe(tcgImage(477065));
  expect(view.queryByRole("img", { name: "Morpeko V-UNION, four individual cards" })).toBeNull();
});

it.each([
  [541771, 284018],
  [541782, 497544],
  [542049, 283953],
  [542059, 497541],
  [542070, 283960],
  [637547, 497544],
  [637552, 497544],
  [637556, 497544],
  [637557, 497545],
  [637558, 497544],
  [637562, 488105],
  [637566, 488105],
  [637574, 488105],
  [637589, 284051],
])("uses labeled full-size base artwork for %i", (pid, basePid) => {
  const view = render(<CardImage name="Worlds card" src={tcgImage(pid)} alt="card" />);
  for (let i = 0; i < 5; i++) fireEvent.error(view.getByAltText("card"));
  expect(view.getByAltText("card").getAttribute("src")).toBe(tcgImage(basePid, true));
  expect(view.getByText("Base art").getAttribute("title")).toBe("Exact version not shown");
});
