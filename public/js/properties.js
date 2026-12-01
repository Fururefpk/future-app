'use strict';
window.FPH = window.FPH || {};

window.FPH.properties = (() => {
  const { api, storage:{Cache} } = FPH;

  async function getAll(params={}) {
    return api.get('/properties', {params, auth:false});
  }

  async function getFeatured() {
    const hit = Cache.get('properties:featured');
    if (hit) return hit;
    const d = await api.get('/properties/featured', {auth:false});
    Cache.set('properties:featured', d);
    return d;
  }

  async function getCities() {
    const hit = Cache.get('properties:cities');
    if (hit) return hit;
    const d = await api.get('/properties/cities', {auth:false});
    Cache.set('properties:cities', d);
    return d;
  }

  // fresh:true skips the cache (edit form). Sends the token when signed in so
  // owners can open their own non-public listings.
  async function getById(id, { fresh = false } = {}) {
    if (!fresh) {
      const hit = Cache.get(`property:${id}`);
      if (hit) return hit;
    }
    const d = await api.get(`/properties/${id}`);
    Cache.set(`property:${id}`, d);
    return d;
  }

  async function getMyListings() {
    if (!FPH.auth.getUser()) throw new Error('Not authenticated');
    return api.get('/properties/me');
  }

  async function create(payload, images=[]) {
    Cache.del('properties:featured');
    const fd = new FormData();
    Object.entries(payload).forEach(([k,v]) => fd.append(k, v));
    images.forEach(img => fd.append('images', img));
    return api.upload('POST', '/properties', fd);
  }

  async function update(id, payload, images=[]) {
    Cache.del(`property:${id}`);
    const fd = new FormData();
    Object.entries(payload).forEach(([k,v]) => fd.append(k, v));
    images.forEach(img => fd.append('images', img));
    return api.upload('PUT', `/properties/${id}`, fd);
  }

  async function remove(id) {
    Cache.del(`property:${id}`);
    return api.del(`/properties/${id}`);
  }

  async function removeImage(id, publicId) {
    Cache.del(`property:${id}`);
    return api.patch(`/properties/${id}/images`, {publicId});
  }

  async function getStats(id) {
    return api.get(`/properties/${id}/stats`);
  }

  const TYPES = ['apartment','house','studio','office','commercial'];
  const CITIES = ['Accra','Kumasi','Takoradi','Cape Coast','Tamale','Tema','Ashaiman','Sunyani'];

  return { getAll, getFeatured, getCities, getById, getMyListings, create, update, remove, removeImage, getStats, TYPES, CITIES };
})();