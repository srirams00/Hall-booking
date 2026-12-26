import jubilee from '../assets/halls/jubilee.webp'
import jubilee480 from '../assets/halls/jubilee-480.webp'
import comAV from '../assets/halls/comAV.webp'
import comAV480 from '../assets/halls/comAV-480.webp'
import lawley from '../assets/halls/lawley.webp'
import lawley480 from '../assets/halls/lawley-480.webp'
import boardRoom from '../assets/halls/Board-Room.webp'
import boardRoom480 from '../assets/halls/Board-Room-480.webp'
import sail from '../assets/halls/sail.webp'
import sail480 from '../assets/halls/sail-480.webp'
import toulouse from '../assets/halls/toulouse.webp'
import toulouse480 from '../assets/halls/toulouse-480.webp'
import marian from '../assets/halls/marian-hall.webp'
import marian480 from '../assets/halls/marian-hall-480.webp'
import mca from '../assets/halls/MCA.webp'
import mca480 from '../assets/halls/MCA-480.webp'
import tvAv from '../assets/halls/TV-AV.webp'
import tvAv480 from '../assets/halls/TV-AV-480.webp'

const HALL_IMAGE_MAP = {
  jubilee,
  comAV,
  lawley,
  board_room: boardRoom,
  sail,
  toulouse,
  marian,
  MCA: mca,
  TV: tvAv,
}

const HALL_IMAGE_480_MAP = {
  jubilee: jubilee480,
  comAV: comAV480,
  lawley: lawley480,
  board_room: boardRoom480,
  sail: sail480,
  toulouse: toulouse480,
  marian: marian480,
  MCA: mca480,
  TV: tvAv480,
}

export function getHallImage(imageKey) {
  if (!imageKey) return sail
  if (HALL_IMAGE_MAP[imageKey]) return HALL_IMAGE_MAP[imageKey]
  if (/^https?:\/\//i.test(imageKey)) return imageKey
  return sail
}

export function getHallImageSrcSet(imageKey) {
  if (!imageKey || /^https?:\/\//i.test(imageKey)) return undefined
  const img = HALL_IMAGE_MAP[imageKey] || sail
  const img480 = HALL_IMAGE_480_MAP[imageKey] || sail480
  return `${img480} 480w, ${img} 900w`
}

export const HALL_IMAGE_OPTIONS = Object.keys(HALL_IMAGE_MAP).map((key) => ({
  value: key,
  label: key.replace('_', ' '),
}))
