<?php
/**
 * Abbeygate Admin Panel: Staff Inbox
 *
 * Also stores the Google title and description of blog posts, which the website reads.
 *
 * Lets the admin panel list enquiries and support tickets, answer enquiries and set a status.
 * Answering a ticket uses the staff-reply route that already exists in "Abbeygate Headless Support Tickets".
 *
 * Install as a new PHP snippet in WPCode (run everywhere). It adds routes only: no existing snippet,
 * enquiry or ticket is changed by switching it on, and switching it off removes it completely.
 * Every route needs a signed-in WordPress user who can manage WooCommerce.
 */

add_action( 'init', function () {
    foreach ( array( 'abbeygate_seo_title', 'abbeygate_seo_description' ) as $key ) {
        register_post_meta( 'post', $key, array(
            'type'              => 'string',
            'single'            => true,
            'default'           => '',
            'show_in_rest'      => true,
            'sanitize_callback' => 'sanitize_text_field',
        ) );
    }
}, 20 );

add_action( 'rest_api_init', function () {
    $staff_only = function () {
        return current_user_can( 'manage_woocommerce' );
    };

    // GET headless/v1/staff/inbox
    register_rest_route( 'headless/v1', '/staff/inbox', array(
        'methods'             => 'GET',
        'permission_callback' => $staff_only,
        'callback'            => function () {
            $load = function ( $type, $orderby ) {
                return get_posts( array(
                    'post_type'      => $type,
                    'post_status'    => 'publish',
                    'posts_per_page' => 200,
                    'orderby'        => $orderby,
                    'order'          => 'DESC',
                ) );
            };

            $enquiries = array();
            foreach ( $load( 'enquiry', 'date' ) as $post ) {
                $replies     = get_post_meta( $post->ID, '_enquiry_replies', true );
                $enquiries[] = array(
                    'id'         => $post->ID,
                    'title'      => $post->post_title,
                    'content'    => $post->post_content,
                    'status'     => (string) get_post_meta( $post->ID, '_enquiry_status', true ),
                    'created_at' => get_post_time( 'c', true, $post ),
                    'replies'    => is_array( $replies ) ? array_values( $replies ) : array(),
                );
            }

            $tickets = array();
            foreach ( $load( 'support_ticket', 'modified' ) as $post ) {
                $meta = function ( $key, $default = '' ) use ( $post ) {
                    $value = get_post_meta( $post->ID, $key, true );
                    return $value ? $value : $default;
                };
                $tickets[] = array(
                    'id'             => $post->ID,
                    'ticket_number'  => $meta( '_ticket_number', 'ABY-' . $post->ID ),
                    'subject'        => $post->post_title,
                    'customer_name'  => $meta( '_customer_name', 'Customer' ),
                    'customer_email' => $meta( '_customer_email' ),
                    'category'       => $meta( '_category', 'general' ),
                    'status'         => $meta( '_ticket_status', 'open' ),
                    'order_id'       => $meta( '_order_id' ),
                    'last_reply_by'  => $meta( '_last_reply_by', 'customer' ),
                    'updated_at'     => get_post_modified_time( 'c', true, $post ),
                );
            }

            nocache_headers();
            return rest_ensure_response( array( 'enquiries' => $enquiries, 'tickets' => $tickets ) );
        },
    ) );

    // POST headless/v1/staff/enquiries/{id}/reply  { message }
    register_rest_route( 'headless/v1', '/staff/enquiries/(?P<id>\d+)/reply', array(
        'methods'             => 'POST',
        'permission_callback' => $staff_only,
        'callback'            => function ( $request ) {
            $post    = get_post( absint( $request['id'] ) );
            $message = sanitize_textarea_field( (string) $request->get_param( 'message' ) );
            if ( ! $post || 'enquiry' !== $post->post_type ) {
                return new WP_Error( 'not_found', 'Enquiry not found.', array( 'status' => 404 ) );
            }
            if ( '' === trim( $message ) ) {
                return new WP_Error( 'missing_message', 'Reply message is required.', array( 'status' => 400 ) );
            }

            // The form saves its answers as "<strong>Email:</strong> value<br/>".
            $answer = function ( $label ) use ( $post ) {
                $found = preg_match( '/<strong>' . $label . ':<\/strong>([^<]*)/', $post->post_content, $m );
                return $found ? trim( html_entity_decode( $m[1], ENT_QUOTES, 'UTF-8' ) ) : '';
            };
            $email = sanitize_email( $answer( 'Email' ) );
            $name  = $answer( 'Name' );
            if ( ! is_email( $email ) ) {
                return new WP_Error( 'missing_email', 'This enquiry has no valid email address.', array( 'status' => 400 ) );
            }

            $font  = "Josefin Sans,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif";
            $html  = '<div style="background-color:#f7f1e2;padding:32px 16px;font-family:' . $font . ';color:#251729;">';
            $html .= '<div style="max-width:600px;margin:0 auto;border:1px solid #dfd4c0;border-radius:8px;padding:36px;">';
            $html .= '<div style="text-align:center;margin-bottom:24px;"><img src="https://abbeygate-business.com/images/logo/abbeygate-business-logo.png" alt="Abbeygate Business" width="155" style="border:none;height:auto;" /></div>';
            $html .= '<p style="font-size:15px;line-height:1.65;">Dear ' . esc_html( $name ? $name : 'Customer' ) . ',</p>';
            $html .= '<div style="font-size:15px;line-height:1.65;">' . nl2br( esc_html( $message ) ) . '</div>';
            $html .= '<p style="font-size:15px;line-height:1.65;margin-top:24px;">Kind regards,<br><strong>The Abbeygate Business Team</strong></p>';
            $html .= '</div></div>';

            $sent = wp_mail( $email, 'Your enquiry to Abbeygate Business', $html, array(
                'Content-Type: text/html; charset=UTF-8',
                'From: Abbeygate Business <sales@abbeygate-england.com>',
                'Reply-To: Abbeygate Business <enquiries@abbeygate-england.com>',
            ) );
            if ( ! $sent ) {
                return new WP_Error( 'email_failed', 'The email could not be sent.', array( 'status' => 500 ) );
            }

            $replies   = get_post_meta( $post->ID, '_enquiry_replies', true );
            $replies   = is_array( $replies ) ? $replies : array();
            $replies[] = array( 'message' => $message, 'created_at' => gmdate( 'c' ) );
            // WordPress strips slashes when it saves meta.
            update_post_meta( $post->ID, '_enquiry_replies', wp_slash( $replies ) );
            update_post_meta( $post->ID, '_enquiry_status', 'done' );
            return rest_ensure_response( array( 'success' => true ) );
        },
    ) );

    // POST headless/v1/staff/{enquiries|tickets}/{id}/status  { status }
    register_rest_route( 'headless/v1', '/staff/(?P<kind>enquiries|tickets)/(?P<id>\d+)/status', array(
        'methods'             => 'POST',
        'permission_callback' => $staff_only,
        'callback'            => function ( $request ) {
            $is_ticket = 'tickets' === $request['kind'];
            $status    = (string) $request->get_param( 'status' );
            $allowed   = $is_ticket ? array( 'open', 'waiting_customer', 'resolved' ) : array( 'new', 'done' );
            $post      = get_post( absint( $request['id'] ) );
            if ( ! $post || ( $is_ticket ? 'support_ticket' : 'enquiry' ) !== $post->post_type ) {
                return new WP_Error( 'not_found', 'Not found.', array( 'status' => 404 ) );
            }
            if ( ! in_array( $status, $allowed, true ) ) {
                return new WP_Error( 'bad_status', 'Unknown status.', array( 'status' => 400 ) );
            }
            update_post_meta( $post->ID, $is_ticket ? '_ticket_status' : '_enquiry_status', $status );
            return rest_ensure_response( array( 'success' => true ) );
        },
    ) );
} );
