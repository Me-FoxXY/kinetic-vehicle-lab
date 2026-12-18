// Timer queries are polled asynchronously. Drop results from another view
// or disjoint GPU clock interval, and bound the number of in-flight queries.
export class GpuTimer {
  constructor(gl) {
    this.gl = gl;
    this.ext = gl.getExtension?.("EXT_disjoint_timer_query_webgl2");
    this.pending = [];
  }
  begin(view) {
    const { gl, ext, pending } = this;
    if (!ext || gl.isContextLost()) return;
    if (gl.getParameter(ext.GPU_DISJOINT_EXT)) {
      this.reset();
      return;
    }
    let ms;
    while (
      pending.length &&
      gl.getQueryParameter(pending[0].q, gl.QUERY_RESULT_AVAILABLE)
    ) {
      const item = pending.shift();
      if (view === item.view)
        ms = gl.getQueryParameter(item.q, gl.QUERY_RESULT) / 1e6;
      gl.deleteQuery(item.q);
    }
    if (pending.length < 5) {
      const q = gl.createQuery();
      if (q) {
        gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
        this.active = { q, view };
      }
    }
    return ms;
  }
  end() {
    if (!this.active) return;
    this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
    this.pending.push(this.active);
    this.active = null;
  }
  reset() {
    this.end();
    for (const { q } of this.pending) this.gl.deleteQuery(q);
    this.pending = [];
  }
}
