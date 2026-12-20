import jubilee from '../assets/halls/jubilee.JPG'
import comAV from '../assets/halls/comAV.JPG'
import lawley from '../assets/halls/lawley.JPG'
import boardRoom from '../assets/halls/Board-Room.JPG'
import sail from '../assets/halls/sail.jpg'
import toulouse from '../assets/halls/toulouse.jpg'
import marian from '../assets/halls/marian-hall.jpg'
import mca from '../assets/halls/MCA.jpg'
import tvAv from '../assets/halls/TV-AV.jpg'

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
