const releaseId = "phase1-dashboard-v2";
const rawRoot =
  "https://raw.githubusercontent.com/Airbus-A330/stimuli-repo/eb842390785667122ff71faee0bee9ada623d133";

// In published stimulus ID order, from the engine's media manifest. This is
// release-specific so later releases cannot inherit a filename by numeric ID.
const paths = [
  "image/Dekalb Ave (Broadway) - 1.jpg",
  "image/Dekalb Ave (Broadway) - 2.jpg",
  "image/Dekalb Ave (Broadway) - 3.jpg",
  "image/Dekalb Ave (Broadway) - 4.jpg",
  "image/Dekalb Ave (Broadway) - 5.png",
  "image/Spring Street (8th Ave) - 1.jpg",
  "image/Spring Street (8th Ave) - 2.jpg",
  "image/Spring Street (8th Ave) - 3.jpg",
  "image/Spring Street (8th Ave) - 4.jpg",
  "image/Spring Street (8th Ave) - 5.jpg",
  "image/Atlantic Ave Barclays Ctr (4th Ave) - 1.jpg",
  "image/Atlantic Ave Barclays Ctr (4th Ave) - 2.jpg",
  "image/Atlantic Ave Barclays Ctr (4th Ave) - 3.jpg",
  "image/Atlantic Ave Barclays Ctr (4th Ave) - 4.jpg",
  "image/Atlantic Ave Barclays Ctr (4th Ave) - 5.jpg",
  "image/7th Ave (6th Ave) - 1.jpg",
  "image/7th Ave (6th Ave) - 2.jpg",
  "image/7th Ave (6th Ave) - 3.jpg",
  "image/7th Ave (6th Ave) - 4.jpg",
  "image/7th Ave (6th Ave) - 5.jpg",
  "image/Canal St. (Lex) - 1.JPG",
  "image/Canal St. (Lex) - 2.jpg",
  "image/Canal St. (Lex) - 3.jpg",
  "image/Canal St. (Lex) - 4.jpeg",
  "image/Canal St. (Lex) - 5.jpg",
  "audio/Spring St (8th Ave) - Audio 1.mp3",
  "audio/Spring St (8th Ave) - Audio.mp3 2.mp3",
  "audio/Canal St (Broadway) - Audio.mp3",
  "audio/Canal St (Nassau) - Audio.mp3",
  "audio/Atlantic Ave Barclays Ctr (4th Ave) - Audio 1.mp3",
  "audio/Atlantic Ave Barclays Ctr (4th Ave) - Audio 2.mp3",
  "audio/Dekalb Ave (Broadway) - Audio 1.mp3",
  "audio/Dekalb Ave (Broadway) - Audio 2.mp3",
];

export function stimulusMedia(publication, item) {
  const path =
    publication.manifest.releaseId === releaseId ? paths[item.id - 1] : null;
  const remote = path?.startsWith(`${item.modality}/`)
    ? `${rawRoot}/${path.split("/").map(encodeURIComponent).join("/")}`
    : null;
  // The researcher corrected the photographed platform. Only the gallery
  // placement changes; the release's stimulus and score joins are untouched.
  const correctedGroup =
    item.groupId === "canal-lex-6" && path?.startsWith("image/Canal St. (Lex)");
  const image =
    publication.media(item.media?.display) ??
    (item.modality === "image" && item.mediaVerification === "verified"
      ? remote
      : null);
  const publishedAudio = publication.media(item.media?.audio);
  const externalAudio = item.modality === "audio" ? remote : null;
  return {
    groupId: correctedGroup ? "canal-broadway-nq" : item.groupId,
    correctedGroup,
    image,
    thumbnail: publication.media(item.media?.thumbnail) ?? image,
    audio: publishedAudio ?? externalAudio,
    provisionalAudio: !publishedAudio && Boolean(externalAudio),
  };
}
