export function createRouteFrontier(priorities) {
  const heap = [];
  const positions = new Int32Array(priorities.length).fill(-1);
  const arrivals = new Uint32Array(priorities.length);
  let nextArrival = 0;

  function precedes(a, b) {
    return priorities[a] < priorities[b] || (priorities[a] === priorities[b] && arrivals[a] < arrivals[b]);
  }

  function move(vertex, position) {
    heap[position] = vertex;
    positions[vertex] = position;
  }

  function add(vertex) {
    let position = positions[vertex];
    // Equal-priority vertices are still visited in the old insertion order.
    if (position === -1) {
      position = heap.length;
      arrivals[vertex] = nextArrival++;
    }
    while (position > 0) {
      const parent = (position - 1) >> 1;
      if (!precedes(vertex, heap[parent])) break;
      move(heap[parent], position);
      position = parent;
    }
    move(vertex, position);
  }

  function take() {
    const first = heap[0];
    const last = heap.pop();
    positions[first] = -1;
    if (heap.length) {
      let position = 0;
      for (let child = 1; child < heap.length; child = position * 2 + 1) {
        if (child + 1 < heap.length && precedes(heap[child + 1], heap[child])) child++;
        if (!precedes(heap[child], last)) break;
        move(heap[child], position);
        position = child;
      }
      move(last, position);
    }
    return first;
  }

  return { add, take, get size() { return heap.length; } };
}
