import jubilee from '../assets/halls/jubilee.webp'
import comAV from '../assets/halls/comAV.webp'
import lawley from '../assets/halls/lawley.webp'
import boardRoom from '../assets/halls/Board-Room.webp'
import sail from '../assets/halls/sail.webp'
import toulouse from '../assets/halls/toulouse.webp'
import marian from '../assets/halls/marian-hall.webp'
import mca from '../assets/halls/MCA.webp'
import tvAv from '../assets/halls/TV-AV.webp'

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

export function getHallImage(imageKey) {
  if (!imageKey) return sail
  if (HALL_IMAGE_MAP[imageKey]) return HALL_IMAGE_MAP[imageKey]
  if (/^https?:\/\//i.test(imageKey)) return imageKey
  return sail
}

export const HALL_IMAGE_OPTIONS = Object.keys(HALL_IMAGE_MAP).map((key) => ({
  value: key,
  label: key.replace('_', ' '),
}))
