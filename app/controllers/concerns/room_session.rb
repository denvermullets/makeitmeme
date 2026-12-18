# Finds the live Room by the URL's code and the Player by the browser's signed token cookie.
module RoomSession
  extend ActiveSupport::Concern

  included do
    helper_method :current_room, :current_player if respond_to?(:helper_method)
  end

  private

  def current_room
    @current_room ||= Room.live_by_code(params[:code])
  end

  def current_player
    @current_player ||= current_room&.player_for(browser_token)
  end

  def browser_token = cookies.signed[:browser_token]

  def remember_browser_token(token)
    cookies.permanent.signed[:browser_token] = token
  end

  # 404 for an unknown or expired Room.
  def require_room
    head :not_found unless current_room
  end

  # No seat in the Room: 401 by default, controllers serving pages redirect instead.
  def require_player
    deny_player unless current_player
  end

  # The look picked on the create/join form (avatar_face, avatar_hat, avatar_color params). Unknown parts fall back to
  # the nickname's derived look. Remembered in a cookie so the form opens on it next time.
  def avatar_from_params
    avatar = Avatar.build(face: params[:avatar_face], hat: params[:avatar_hat], color: params[:avatar_color],
                          seed: params[:nickname].to_s.strip)
    cookies.permanent[:avatar] = [avatar.face, avatar.hat, avatar.color].join('.')
    avatar
  end

  # The look the create/join form starts on: the last one this browser picked, else a random one.
  def remembered_avatar
    face, hat, color = cookies[:avatar].to_s.split('.')
    face ? Avatar.build(face:, hat:, color:) : Avatar.random
  end

  def deny_player = head(:unauthorized)

  def deny_player_with_redirect = redirect_to(root_path)
end
