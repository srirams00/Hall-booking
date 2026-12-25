export const routeLoaders = {
  '/': () => import('../pages/Home'),
  '/halls': () => import('../pages/BrowseHalls'),
  '/about': () => import('../pages/About'),
  '/login': () => import('../pages/Login'),
  '/department': () => import('../pages/DepartmentDashboard'),
  '/manager': () => import('../pages/ManagerDashboard'),
  '/principal': () => import('../pages/PrincipalDashboard'),
}

const prefetched = new Set()

export function prefetchRoute(path) {
  const loader = routeLoaders[path]
  if (!loader || prefetched.has(path)) return
  prefetched.add(path)
  loader().catch(() => prefetched.delete(path))
}
