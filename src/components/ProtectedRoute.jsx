import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { Card, Skeleton, TableSkeleton } from './ui/primitives'

export default function ProtectedRoute({ allowedRoles, children }) {
  const { profile, loading } = useAuth()

  if (loading) {
    return (
      <div className="fluid-container flex flex-col gap-5 py-8" aria-busy="true">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full rounded-xl" />
          ))}
        </div>
        <Card className="overflow-hidden">
          <TableSkeleton rows={4} />
        </Card>
      </div>
    )
  }

  if (!profile) {
    return <Navigate to="/login" replace />
  }

  if (allowedRoles && !allowedRoles.includes(profile.role)) {
    const homeByRole = {
      department: '/department',
      manager: '/manager',
      principal: '/principal',
    }
    return <Navigate to={homeByRole[profile.role] || '/'} replace />
  }

  return children
}
