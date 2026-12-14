/** Operações de lista usadas dentro de edit(): mutam o array recebido. */
export const removeById = (list, id) => {
  const i = list.findIndex((x) => x.id === id)
  if (i >= 0) list.splice(i, 1)
}

export const moveUp = (list, id) => {
  const i = list.findIndex((x) => x.id === id)
  if (i > 0) [list[i - 1], list[i]] = [list[i], list[i - 1]]
}

export const byId = (list, id) => list.find((x) => x.id === id)
